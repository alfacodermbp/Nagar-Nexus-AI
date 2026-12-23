"""Explicitly authorized synthetic Supabase accounts only. Retains a resolved case."""

import base64
import hashlib
import io
import os
import re
import secrets
import sys
from pathlib import Path
from contextlib import ExitStack
from dotenv import load_dotenv
from PIL import Image
import httpx

root = Path(__file__).resolve().parents[1]
load_dotenv(root / ".env", interpolate=False)
sys.path.insert(0, str(root / "services/api"))


def photo(color):
    buf = io.BytesIO()
    Image.new("RGB", (128, 96), color).save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def check(ok, step):
    if not ok:
        raise RuntimeError(step)


def verify():
    key = os.getenv("SUPABASE_SECRET_KEY", "")
    check(key.startswith("sb_secret_"), "Missing SUPABASE_SECRET_KEY")
    os.environ.update(APP_ENV="production", NAGAR_ALERT_CHANNEL="")
    import main
    from fastapi.testclient import TestClient

    check(main.has_auth and main.hosted and not main.demo, "Hosted settings")
    ids, tokens = {}, {}
    with ExitStack() as cleanup:
        auth = cleanup.enter_context(
            httpx.Client(base_url=main.project + "/auth/v1/", timeout=25)
        )
        client = cleanup.enter_context(TestClient(main.app))
        admin = {"apikey": key}
        public = {"apikey": main.publishable}
        users = auth.get("admin/users?per_page=100", headers=admin)
        check(users.is_success, "Auth admin access")
        for role in ["citizen", "officer", "worker"]:
            email = os.environ.get("FIXTURE_" + role.upper(), "")
            check(
                re.fullmatch(
                    "nagar-check-" + role + r"-[0-9a-f]{8}@example\.invalid", email
                ),
                "Explicit fixture addresses required",
            )
            matches = [u for u in users.json()["users"] if u.get("email") == email]
            check(len(matches) == 1, "Missing test account")
            ids[role] = matches[0]["id"]
            with main.db() as q:
                check(
                    q("select role from profiles where id=?", ids[role])
                    == [{"role": "citizen"}],
                    "Unexpected starting role",
                )
            pw = secrets.token_urlsafe(35) + "1!aA"
            updated = auth.put(
                "admin/users/" + ids[role], headers=admin, json={"password": pw}
            )
            check(updated.is_success, "Test login reset")
            login = auth.post(
                "token?grant_type=password",
                headers=public,
                json={"email": email, "password": pw},
            )
            check(
                login.is_success and login.json()["user"]["id"] == ids[role],
                "Fixture login",
            )
            tokens[role] = {"Authorization": "Bearer " + login.json()["access_token"]}
            cleanup.callback(auth.post, "logout", headers={**public, **tokens[role]})

        def roles(restore):
            with main.db() as q:
                for role in ("officer", "worker"):
                    q(
                        "update profiles set role=? where id=?",
                        "citizen" if restore else role,
                        ids[role],
                    )
            if restore:
                print("Temporary roles revoked")

        def call(role, path, payload=None, status=200):
            r = client.request(
                "GET" if payload is None else "POST",
                "/api/v1/" + path,
                headers=tokens.get(role, {}),
                json=payload,
            )
            check(r.status_code == status, f"{role} {path} returned {r.status_code}")
            return r.json()

        data = dict(
            x=80.32,
            y=26.475,
            category="Road litter",
            description="Synthetic multi-photo workflow test",
            images=[photo(x) for x in ("red", "blue", "green", "yellow")],
            request=secrets.token_hex(16),
        )
        cid = call("citizen", "complaints", data)["id"]
        print("Synthetic case", cid)
        check(
            call("citizen", "complaints", data)["id"] == cid, "Retry duplicated report"
        )
        media = "media/" + cid + "/"
        call("anonymous", media + "before", status=401)
        call("worker", media + "before2", status=403)
        cleanup.callback(roles, True)
        roles(False)
        call("worker", media + "before4", status=403)
        for role, status in [
            ("officer", "Under Review"),
            ("officer", "Verified"),
            ("officer", "Assigned"),
            ("worker", "In Progress"),
            ("worker", "Completed"),
            ("officer", "Citizen Verification"),
            ("citizen", "Resolved"),
        ]:
            call(
                role,
                "complaints/" + cid + "/status",
                dict(
                    status=status,
                    worker=ids["worker"],
                    image=photo("white") if status == "Completed" else None,
                ),
            )
        unique = set()
        for kind in ("before", "before2", "before3", "before4", "after"):
            link = call("citizen", media + kind)[0]
            check(
                link["expiresIn"] == 60
                and link["url"].startswith(main.project + "/storage/v1/object/sign/"),
                "Signed access",
            )
            r = httpx.get(link["url"], timeout=25)
            check(
                r.status_code == 200 and r.content.startswith(b"\xff\xd8"),
                "JPEG download",
            )
            unique.add(hashlib.sha256(r.content).digest())
        check(len(unique) == 5, "Expected five distinct photos")
        check(
            any(
                c["id"] == cid and c["status"] == "Resolved"
                for c in call("citizen", "complaints")["cases"]
            ),
            "Resolution",
        )
        print(
            "PASS private uploads, denied reads, retry, assignment, resolution and five signed downloads"
        )


if __name__ == "__main__":
    try:
        verify()
    except Exception as exc:
        sys.exit(str(exc) if type(exc) is RuntimeError else type(exc).__name__)
