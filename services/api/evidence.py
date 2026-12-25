"""Private Supabase evidence. Call only after authorizing the case."""

import base64
import os
import re
import secrets
from urllib.parse import urlsplit
import httpx
from fastapi import HTTPException
from contextvars import ContextVar

session = ContextVar("storage_authorization", default="")

BUCKET = "nagar-evidence"
LIMIT = 4 * 1024 * 1024
TTL = 60
PATTERN = re.compile(r"KN-[A-F0-9]{8}/(?:before[234]?|after|(?:rain|support|cleanup)[a-f0-9]{16})-[a-f0-9]{32}\.jpg")


def request(method, path, **kwargs):
    admin = path == "bucket" or path.startswith("bucket/")
    key = os.getenv("SUPABASE_SECRET_KEY" if admin else "SUPABASE_PUBLISHABLE_KEY", "")
    origin = os.getenv("SUPABASE_URL", "").rstrip("/")
    if not re.fullmatch(
        r"https://[a-z0-9-]+\.supabase\.co", origin
    ) or not key.startswith("sb_secret_" if admin else "sb_publishable_"):
        raise HTTPException(503, "Private storage is not configured")
    headers = {"apikey": key}
    if not admin:
        if not session.get().startswith("Bearer "):
            raise HTTPException(401, "Sign in required")
        headers["Authorization"] = session.get()
    if "content" in kwargs:
        headers["Content-Type"] = "image/jpeg"
    try:
        for attempt in range(2):
            try:
                response = httpx.request(
                    method,
                    origin + "/storage/v1/" + path,
                    headers=headers,
                    timeout=12,
                    follow_redirects=False,
                    **kwargs,
                )
                break
            except httpx.TransportError:
                if attempt or not path.startswith("object/sign/"):
                    raise
        response.raise_for_status()
        return response
    except httpx.HTTPError:
        raise HTTPException(503, "Private storage unavailable. Please retry.") from None


def provision():
    buckets = request("GET", "bucket").json()
    if not any(b.get("id") == BUCKET for b in buckets):
        request(
            "POST",
            "bucket",
            json={
                "id": BUCKET,
                "name": BUCKET,
                "public": False,
                "file_size_limit": LIMIT,
                "allowed_mime_types": ["image/jpeg"],
            },
        )
    verify()


def verify():
    info = request("GET", "bucket/" + BUCKET).json()
    if (
        info.get("public") is not False
        or info.get("allowed_mime_types") != ["image/jpeg"]
        or not 0 < int(info.get("file_size_limit") or 0) <= LIMIT
    ):
        raise HTTPException(503, "Unsafe or incompatible evidence bucket configuration")


def object_name(cid, kind):
    path = f"{cid}/{kind}-{secrets.token_hex(16)}.jpg"
    return path


def upload(path, body):
    if not PATTERN.fullmatch(path):
        raise HTTPException(422, "Invalid evidence path")
    data = base64.b64decode(body, validate=True)
    if len(data) > LIMIT:
        raise HTTPException(413, "Image too large")
    request("POST", f"object/{BUCKET}/{path}", content=data)
    return path


def remove(path):
    if PATTERN.fullmatch(path):
        request("DELETE", "object/" + BUCKET, json={"prefixes": [path]})


def signed(path):
    if not PATTERN.fullmatch(path):
        raise HTTPException(404, "Missing evidence")
    result = request(
        "POST", f"object/sign/{BUCKET}/{path}", json={"expiresIn": TTL}
    ).json()
    relative = result.get("signedURL", "")
    parts = urlsplit(relative)
    if (
        parts.netloc
        or parts.scheme
        or parts.path != f"/object/sign/{BUCKET}/{path}"
        or not parts.query.startswith("token=")
    ):
        raise HTTPException(503, "Cannot issue private evidence link")
    return os.environ["SUPABASE_URL"].rstrip("/") + "/storage/v1" + relative
