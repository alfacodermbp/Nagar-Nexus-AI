"""Optional hosted duty-desk notifications. Recipients never come from requests."""

import os, re, json, httpx
from collections import deque
from threading import Lock
from time import monotonic

lock = Lock()
sent = deque()


def deliver(cid, status):
    channel = os.getenv("NAGAR_ALERT_CHANNEL", "off")
    if channel not in ("sms", "whatsapp"):
        return "disabled"
    sid = os.getenv("TWILIO_ACCOUNT_SID", "")
    secret = os.getenv("TWILIO_AUTH_TOKEN", "")
    sender = os.getenv("TWILIO_FROM", "")
    desk = os.getenv("NAGAR_DUTY_PHONE", "")
    if not (
        re.fullmatch(r"AC[0-9a-fA-F]{32}", sid)
        and secret
        and all(re.fullmatch(r"\+[1-9]\d{7,14}", p) for p in (sender, desk))
    ):
        return "configuration missing"
    prefix = "whatsapp:" if channel == "whatsapp" else ""
    data = {"To": prefix + desk, "From": prefix + sender}
    template = os.getenv("TWILIO_CONTENT_SID", "")
    if prefix and template:
        data.update(
            ContentSid=template, ContentVariables=json.dumps({"1": cid, "2": status})
        )
    else:
        data["Body"] = f"Nagar Nexus · {cid} · {status}"
    with lock:
        now = monotonic()
        while sent and sent[0] < now - 3600:
            sent.popleft()
        if len(sent) >= 20:
            return "hourly limit"
        sent.append(now)
    try:
        r = httpx.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
            auth=(sid, secret),
            data=data,
            timeout=8,
            follow_redirects=False,
        )
        return "accepted" if r.status_code == 201 else "provider rejected"
    except httpx.HTTPError:
        return "provider unavailable"
