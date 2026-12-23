"""Run locally from the repository root. Only fixed labels and outcomes reach stdout."""

import base64
import io
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit, unquote

import httpx
from dotenv import dotenv_values
from PIL import Image

root = Path(__file__).resolve().parents[1]
os.chdir(root)
sys.path.insert(0, str(root / "services/api"))
server = dotenv_values(".env", interpolate=False)
web = dotenv_values("apps/web/.env.local", interpolate=False)
failed = []


def result(label, value):
    print(label, "PASS" if value else "BLOCKED")
    if not value:
        failed.append(label)


def run(label, callback):
    try:
        result(label, callback())
    except Exception:
        result(label, False)


def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.DEVNULL)


def audit():
    private = [
        server.get(k)
        for k in [
            "DATABASE_URL",
            "SUPABASE_SECRET_KEY",
            "GEMINI_API_KEY",
            "TWILIO_AUTH_TOKEN",
            "NAGAR_DUTY_PHONE",
            "SKY_DEVICE_KEY",
            "TRANSIT_IMPORT_KEY",
            "EXOTEL_API_TOKEN",
            "EXOTEL_API_KEY",
            "EXOTEL_WEBHOOK_PASSWORD",
            "GTFS_STATIC_URL",
            "GTFS_REALTIME_URL",
        ]
    ]
    import json

    for cfg in json.loads(server.get("SKY_DEVICES") or "{}").values():
        private.append(cfg.get("key"))
    if private[0]:
        private.append(unquote(urlsplit(private[0]).password or ""))
    secrets = [s.encode() for s in private if s]
    pattern = re.compile(
        rb"(?:AQ\.[\w-]{32,}|AIza[\w-]{35}|sb_secret_[\w-]{20,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|postgres(?:ql)?://[^/\s:]+:[^\s@]+@)"
    )

    def safe(data):
        return not pattern.search(data) and not any(key in data for key in secrets)

    result(
        "Browser environment allowlist",
        set(web)
        <= {
            "NEXT_PUBLIC_SUPABASE_URL",
            "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
            "NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN",
            "NEXT_PUBLIC_API_BASE_URL",
        }
        and all(safe((v or "").encode()) for v in web.values()),
    )
    result(
        "Ignored environment files",
        len(git("check-ignore", ".env", "apps/web/.env.local").splitlines()) == 2,
    )
    result(
        "Tracked working tree",
        all(
            safe(Path(os.fsdecode(p)).read_bytes())
            for p in git("ls-files", "-z").split(b"\0")
            if p and Path(os.fsdecode(p)).is_file()
        ),
    )
    result(
        "Reachable local Git history",
        safe(git("log", "--all", "-p", "--no-ext-diff", "--text", "--format=%B")),
    )
    static = root / "apps/web/.next/static"
    result(
        "Client build",
        bool(list(static.rglob("*.js")))
        and all(
            safe(p.read_bytes())
            for d in [
                static,
                root / "apps/web/public",
                root / "apps/web/.next/server/app",
            ]
            for p in d.rglob("*")
            if p.is_file()
        ),
    )
    logs = [
        p
        for d in [root, root / "apps/web", root / "services/api"]
        for p in d.glob("*.log")
    ]
    if logs:
        result("Local application log files", all(safe(p.read_bytes()) for p in logs))
    else:
        print("No top-level application log files found")


def hosted():
    url = server.get("SUPABASE_URL") or ""
    key = server.get("SUPABASE_PUBLISHABLE_KEY") or ""
    db = server.get("DATABASE_URL")
    result(
        "Publishable key format and parity",
        key.startswith("sb_publishable_")
        and key == web.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    )
    valid = bool(
        re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url)
    ) and url == web.get("NEXT_PUBLIC_SUPABASE_URL")
    result("Supabase project URL pair", valid)
    if valid:
        run(
            "Supabase Auth settings",
            lambda: (
                httpx.get(
                    url + "/auth/v1/settings", headers={"apikey": key}, timeout=8
                ).status_code
                == 200
            ),
        )
    result("Database URL present", bool(db))
    if db:

        def database():
            import psycopg

            with psycopg.connect(db, sslmode="require", connect_timeout=6) as conn:
                conn.execute("set transaction read only")
                conn.execute("set local role nexus_api")
                return conn.execute(
                    "select to_regclass('nagar.complaints') is not null and has_schema_privilege(current_user,'nagar','usage')"
                ).fetchone()[0]

        run("PostgreSQL schema access", database)


def providers():
    token = web.get("NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN") or ""

    def mapbox():
        if not token.startswith("pk."):
            return False
        r = httpx.get(
            "https://api.mapbox.com/styles/v1/mapbox/dark-v11",
            params={"access_token": token},
            timeout=10,
        )
        return r.status_code == 200 and bool(r.json().get("layers"))

    run("Mapbox style", mapbox)
    with tempfile.TemporaryDirectory() as tmp:
        os.environ.update(APP_ENV="demo", NAGAR_DB=str(Path(tmp) / "verify.db"))
        import main
        from fastapi.testclient import TestClient

        with TestClient(main.app, base_url="http://testserver/api/v1/") as client:

            def login(name):
                response = client.post(
                    "auth/login", json={"name": name, "password": "Kanpur!2026"}
                )
                return {"Authorization": "Bearer " + response.json()["token"]}

            def weather():
                f = client.get("weather", headers=login("officer")).json()
                return (
                    f["low"] <= f["high"]
                    and f["rain"] >= 0
                    and isinstance(f["temperature"], (float, int))
                )

            run("Kanpur weather via FastAPI", weather)

            def vision():
                buf = io.BytesIO()
                Image.new("RGB", (128, 128), "green").save(buf, "PNG")
                data = (
                    "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
                )
                headers = login("citizen")
                r = client.post(
                    "complaints",
                    headers=headers,
                    json=dict(
                        x=80.32,
                        y=26.48,
                        description="Synthetic blank sample",
                        category="Road litter",
                        image=data,
                        consent=True,
                        request="provider-test",
                    ),
                )
                cid = r.json()["id"]
                cases = client.get("complaints", headers=login("officer")).json()[
                    "cases"
                ]
                return any(c["id"] == cid and c["assessment"] for c in cases)

            run("Gemini image to stored assessment", vision)


if __name__ == "__main__":
    try:
        if "--live" in sys.argv:
            hosted()
            providers()
        else:
            audit()
    except Exception:
        print("Check failed. Details suppressed to protect secrets.")
        sys.exit(1)
    sys.exit(int(bool(failed)))
