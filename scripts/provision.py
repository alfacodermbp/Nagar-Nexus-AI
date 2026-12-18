"""Run from the repository root. No settings or provider error text in stdout."""

import hashlib, os, sys, re
from pathlib import Path
from urllib.parse import urlsplit, unquote
import psycopg
from dotenv import load_dotenv

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "services/api"))
import evidence


def settings():
    load_dotenv(root / ".env", interpolate=False)
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    db = os.getenv("DATABASE_URL", "")
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url):
        raise ValueError("SUPABASE_URL")
    if not db:
        raise ValueError("DATABASE_URL")
    d = urlsplit(db)
    ref = urlsplit(url).hostname.split(".")[0]
    if not (
        d.scheme in ("postgresql", "postgres")
        and d.password
        and "YOUR-DATABASE" not in unquote(d.password)
        and (
            d.hostname == f"db.{ref}.supabase.co"
            or (
                d.hostname
                and d.hostname.endswith(".pooler.supabase.com")
                and d.username
                and d.username.endswith("." + ref)
            )
        )
    ):
        raise ValueError("DATABASE_URL")
    return db


def apply(conn):
    conn.execute("set local lock_timeout='5s'")
    conn.execute("select pg_advisory_xact_lock(812347)")
    conn.execute("create schema if not exists nagar")
    conn.execute("revoke all on schema nagar from public, anon, authenticated")
    conn.execute(
        "create table if not exists nagar.migration_log(name text primary key, digest text not null, applied_at timestamptz default now())"
    )
    conn.execute("alter table nagar.migration_log enable row level security")
    for file in sorted((root / "supabase/migrations").glob("*.sql")):
        sql = file.read_text(encoding="utf-8").strip()
        digest = hashlib.sha256(sql.encode()).hexdigest()
        applied = conn.execute(
            "select digest from nagar.migration_log where name=%s", (file.name,)
        ).fetchone()
        if applied:
            if applied[0] != digest:
                raise ValueError("Migration checksum mismatch")
            continue
        if not sql.startswith("begin;") or not sql.endswith("commit;"):
            raise ValueError("Unexpected migration wrapper")
        if (
            file.name.startswith("001")
            and conn.execute(
                "select to_regclass('nagar.profiles') is not null"
            ).fetchone()[0]
        ):
            raise ValueError("Existing unversioned schema requires review")
        conn.execute(sql[6:-7])
        conn.execute(
            "insert into nagar.migration_log(name,digest) values(%s,%s)",
            (file.name, digest),
        )
        print(file.name, "staged")
    conn.execute("grant nexus_api to current_user")
    conn.execute("revoke all on nagar.migration_log from nexus_api")
    checks = (root / "supabase/policy_test.sql").read_text()
    conn.execute(checks.split("begin;", 1)[1].rsplit("rollback;", 1)[0])
    conn.execute("set local role nexus_api")
    conn.execute("select id from nagar.complaints limit 0")
    conn.execute("reset role")


def main():
    try:
        db = settings()
    except ValueError:
        print(
            "Database configuration missing or invalid for this project. No SQL sent."
        )
        return 1
    try:
        with psycopg.connect(
            db, sslmode="require", connect_timeout=10, prepare_threshold=None
        ) as conn:
            apply(conn)
        print("Migrations committed and database permissions checked.")
    except Exception as e:
        print(
            "Migration check failed. Review connection, schema and grants.",
            type(e).__name__,
            getattr(e, "sqlstate", None),
        )
        return 1
    try:
        evidence.provision()
        print("Private JPEG bucket verified.")
    except Exception:
        print(
            "Storage blocked. Check SUPABASE_SECRET_KEY and private bucket configuration."
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
