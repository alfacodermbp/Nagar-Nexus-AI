"""DTMF state machine. Caller numbers and entered PINs are never persisted."""

import base64, hashlib, hmac, os, json, re, secrets
from urllib.parse import parse_qsl
from xml.etree import ElementTree as XML
from fastapi import Response
from engine import wards
from signals import uid, now, SECOND, require, limit, intake
import transit, httpx

zones = [(80.302, 26.483), (80.347, 26.49), (80.314, 26.459), (80.36, 26.466)]
categories = [
    "Missed collection",
    "Illegal dumping",
    "Blocked drain",
    "Road damage",
    "Public transit",
    "Other civic issue",
]
prompts = {
    "consent": (
        "Press 1 to let Twilio record a 15 second issue description and Gemini summarize it for case staff. Avoid personal details. We request deletion after processing. Press 2 to skip.",
        "पंद्रह सेकंड का संदेश रिकॉर्ड करने और जेमिनी से सार बनाने की सहमति के लिए 1, छोड़ने के लिए 2 दबाएँ। निजी जानकारी न दें।",
    ),
    "record": (
        "Speak after the beep. Press hash to finish.",
        "बीप के बाद बोलें। समाप्त करने के लिए हैश दबाएँ।",
    ),
    "lang": (
        "हिंदी के लिए 1 दबाएँ. Press 2 for English.",
        "हिंदी के लिए 1 दबाएँ. Press 2 for English.",
    ),
    "menu": (
        "1 report, 2 track, 3 collection, 4 buses, 5 alerts, 0 assistance. Press star for language.",
        "1 शिकायत, 2 स्थिति, 3 कचरा समय, 4 बस, 5 सूचना, 0 सहायता। भाषा के लिए तारा दबाएँ।",
    ),
    "category": (
        "1 missed pickup, 2 dumping, 3 blocked drain, 4 damaged road, 5 bus, 6 other.",
        "1 कचरा नहीं उठा, 2 कचरा फेंका, 3 नाली बंद, 4 सड़क खराब, 5 बस, 6 अन्य।",
    ),
    "ward": (
        "Select zone. 1 Kakadeo, 2 Swaroop Nagar, 3 Fazalganj, 4 Civil Lines.",
        "क्षेत्र चुनें। 1 काकादेव, 2 स्वरूप नगर, 3 फजलगंज, 4 सिविल लाइंस।",
    ),
    "landmark": (
        "Landmark code. 1 market, 2 school, 3 crossing, 0 unknown.",
        "स्थान। 1 बाजार, 2 स्कूल, 3 चौराहा, 0 पता नहीं।",
    ),
    "setpin": ("Choose a six digit PIN. Keep it private.", "छह अंकों का गोपनीय पिन चुनें।"),
    "confirm": ("1 confirm report, 2 cancel.", "1 शिकायत दर्ज करें, 2 रद्द करें।"),
    "ref": ("Enter eight digit reference.", "आठ अंकों की शिकायत संख्या डालें।"),
    "pin": ("Enter six digit PIN.", "छह अंकों का पिन डालें।"),
    "resolve": ("1 confirm cleanup, 2 dispute.", "1 सफाई की पुष्टि, 2 असहमति।"),
    "bus": ("1 market line, 2 clinic loop.", "1 बाजार मार्ग, 2 क्लिनिक मार्ग।"),
    "end": ("Call ended.", "कॉल समाप्त।"),
}


def hashed(pin, ref):
    return hashlib.scrypt(pin.encode(), salt=ref.encode(), n=16384, r=8, p=1).hex()


def call(m, q, sid, owner, step, key, mode="Simulated"):
    t = now()
    require(re.fullmatch(r"[0-9*]{0,8}", key), "Digits only", 422)
    q("delete from ivr_events where at<?", t - 86400 * SECOND)
    q("delete from ivr_sessions where at<?", t - 86400 * SECOND)
    row = q("select * from ivr_sessions where id=?", sid)
    if not row:
        require(step == 0 and not key, "Start a new call", 409)
        d = dict(state="lang", lang=0, errors=0, mode=mode)
    else:
        r = row[0]
        require(owner == r["owner"])
        require(t - r["at"] <= 120 * SECOND, "Session expired", 410)
        cached = q("select response from ivr_events where id=? and step=?", sid, step)
        if cached:
            return json.loads(cached[0]["response"])
        d = json.loads(r["payload"])
        require(
            mode == d["mode"] and step == r["step"] and d["state"] != "end",
            "Unexpected step",
            409,
        )
    limit(q, "phone-" + owner, 65)

    def tr(en, hi):
        return hi if d["lang"] else en

    state = d["state"]
    msg = ""
    if not row:
        dest = "lang"
    elif key == "*":
        dest = "lang"
        d = {"lang": 0, "mode": mode, "errors": 0}
    elif state == "lang" and key in ("1", "2"):
        d["lang"] = int(key == "1")
        dest = "menu"
    elif state == "menu" and key in list("012345"):
        dest = {"1": "category", "2": "ref", "3": "ward", "4": "bus"}.get(key, "end")
        d["menu"] = key
        if key == "0":
            msg = tr(
                "Select a zone and landmark to report. For assistance contact the ward office.",
                "शिकायत के लिए क्षेत्र और स्थान चुनें। सहायता के लिए वार्ड कार्यालय से संपर्क करें।",
            )
        if key == "5":
            items = q(
                "select title,ward from civic_alerts where public=1 order by seen desc limit 3"
            )
            msg = ", ".join(a["title"] + " " + a["ward"] for a in items) or tr(
                "No published notices.", "कोई सूचना नहीं।"
            )
    elif state == "bus" and key in ("1", "2"):
        data = transit.board(q, demo=m.local_data())
        rid = sorted(data["routes"])[int(key) - 1 : int(key)]
        eta = [
            a["seconds"]
            for b in data["vehicles"]
            if b["route"] in rid
            for a in b["arrivals"]
            if a["stop"] == data["routes"][b["route"]]["stops"][-1]
        ]
        msg = (
            tr("Simulation. ", "अभ्यास। ") if data["origin"] == "Simulated" else ""
        ) + (
            tr("Minutes to terminal ", "अंतिम स्टॉप तक मिनट ") + str(round(min(eta) / 60))
            if eta
            else tr("No estimate.", "समय उपलब्ध नहीं।")
        )
        dest = "menu"
    elif state == "category" and key in list("123456"):
        d["category"] = categories[int(key) - 1]
        dest = "ward"
    elif state == "ward" and key in list("1234"):
        d["zone"] = int(key) - 1
        dest = "landmark"
        if d["menu"] == "3":
            slot = q(
                "select slot from collection_schedules where ward=?", wards[d["zone"]]
            )
            msg = (
                slot[0]["slot"]
                if slot and (m.local_data() or slot[0]["slot"].startswith("Verified:"))
                else tr("Schedule unavailable.", "समय उपलब्ध नहीं।")
            )
            dest = "menu"
    elif state == "landmark" and key in list("0123"):
        d["landmark"] = ["Unspecified", "Market", "School", "Crossing"][int(key)]
        dest = "setpin"
    elif state == "setpin" and len(key) == 6 and key.isdigit():
        d["ref"] = str(10000000 + secrets.randbelow(90000000))
        d["hash"] = hashed(key, d["ref"])
        cat = tr(
            d["category"],
            ["कचरा नहीं उठा", "कचरा फेंका", "नाली बंद", "सड़क खराब", "बस", "अन्य"][
                categories.index(d["category"])
            ],
        )
        msg = (
            cat
            + ", "
            + tr(
                wards[d["zone"]],
                ["काकादेव", "स्वरूप नगर", "फजलगंज", "सिविल लाइंस"][d["zone"]],
            )
            + ", "
            + tr(
                d["landmark"],
                {
                    "Market": "बाजार",
                    "School": "स्कूल",
                    "Crossing": "चौराहा",
                    "Unspecified": "अज्ञात",
                }[d["landmark"]],
            )
            + ". "
        )
        dest = "confirm"
    elif state == "confirm" and key in ("1", "2"):
        dest = "end"
        if key == "1":
            zone = d["zone"]
            w = wards[zone]
            cid = "KN-" + secrets.token_hex(4).upper()
            actor = (
                owner
                if mode == "Simulated"
                else ("ivr:" if mode == "Live" else "ivr:test:") + owner
            )
            if mode != "Simulated":
                q(
                    "insert into profiles(id,role) values(?,'citizen') on conflict(id) do nothing",
                    actor,
                )
            desc = (
                "Phone · " + d["landmark"] + " · zone reference only, verify location"
            )
            dup = q(
                "select id from complaints where ward=? and category=? and description=? and created>? order by created desc limit 1",
                w,
                d["category"],
                desc,
                t - 48 * 3600 * SECOND,
            )
            q(
                "insert into complaints(id,owner,category,description,x,y,ward,priority,status,created,duplicate,request) values(?,?,?,?,?,?,?,?,?,?,?,?)",
                cid,
                actor,
                d["category"],
                desc,
                *zones[zone],
                w,
                "High" if d["category"] == "Blocked drain" else "Normal",
                "Submitted",
                t,
                dup[0]["id"] if dup else None,
                "ivr-" + sid,
            )
            intake(
                q,
                cid,
                "IVR",
                "hi" if d["lang"] else "en",
                "Zone reference · verify on site",
                d["ref"],
                d.pop("hash"),
            )
            m.history(q, cid, "Submitted", actor)
            msg = tr("Reference ", "शिकायत संख्या ") + " ".join(d["ref"]) + ". "
            if (
                mode != "Simulated"
                and os.getenv("IVR_PROVIDER") == "twilio"
                and os.getenv("IVR_RECORDING") == "consent"
                and os.getenv("GEMINI_API_KEY")
            ):
                dest = "consent"
                d["cid"] = cid
    elif state == "consent" and key in ("1", "2"):
        dest = "record" if key == "1" else "end"
    elif state == "ref" and len(key) == 8 and key.isdigit():
        d["ref"] = key
        dest = "pin"
    elif state == "pin" and len(key) == 6 and key.isdigit():
        case = q(
            "select c.id,c.status,i.* from complaints c join case_intake i on c.id=i.id where i.ref=?",
            d["ref"],
        )
        digest = hashed(key, d["ref"])
        if (
            case
            and case[0]["locked"] <= t
            and secrets.compare_digest(case[0]["pin"], digest)
        ):
            c = case[0]
            d["cid"] = c["id"]
            q("update case_intake set failures=0 where id=?", c["id"])
            hindi = {
                "Submitted": "दर्ज",
                "Under Review": "जाँच जारी",
                "Verified": "सत्यापित",
                "Assigned": "काम सौंपा",
                "In Progress": "काम जारी",
                "Completed": "काम पूरा",
                "Citizen Verification": "आपकी पुष्टि बाकी",
                "Resolved": "समाधान हुआ",
                "Rejected": "अस्वीकृत",
                "Disputed": "विवादित",
                "Reopened": "दोबारा खुला",
                "Escalated": "उच्च अधिकारी को भेजा",
            }
            msg = (
                tr(
                    "Status " + c["status"],
                    "स्थिति " + hindi.get(c["status"], c["status"]),
                )
                + ". "
            )
            dest = "resolve" if c["status"] == "Citizen Verification" else "end"
        else:
            if case:
                q(
                    "update case_intake set failures=case when failures>=4 then 0 else failures+1 end,locked=case when failures>=4 then ? else locked end where id=? and locked<=?",
                    t + 900 * SECOND,
                    case[0]["id"],
                    t,
                )
            msg = tr("Cannot verify.", "सत्यापन असफल।")
            dest = "end"
    elif state == "resolve" and key in ("1", "2"):
        c = q("select * from complaints where id=?", d["cid"])[0]
        require(c["status"] == "Citizen Verification", "Status changed", 409)
        if key == "1" and q(
            "select id from rain_checks where cid=? and state in ('Due','Review')",
            c["id"],
        ):
            target = None
            msg = tr("Rain inspection pending.", "बारिश के बाद जाँच बाकी है।")
        else:
            target = "Resolved" if key == "1" else "Disputed"
        dest = "end"
        if target:
            q("update complaints set status=? where id=?", target, c["id"])
            m.history(q, c["id"], target, c["owner"], "PIN verified by phone")
            msg = tr("Response received.", "उत्तर दर्ज हुआ।")
    else:
        d["errors"] += 1
        dest = state if d["errors"] < 3 else "end"
        msg = tr("Invalid key. ", "गलत अंक। ")
    if step >= 32:
        dest = "end"
    d["state"] = dest
    response = dict(
        session=sid,
        step=step + 1,
        state=dest,
        mode=mode,
        lang="hi-IN" if d["lang"] else "en-IN",
        digits={"ref": 8, "pin": 6, "setpin": 6}.get(dest, 1),
        prompt=msg + prompts[dest][d["lang"]],
    )
    if state == "confirm" and key == "1":
        response["reference"] = d["ref"]
    if dest == "end":
        d = {"state": "end", "mode": mode}
    q(
        "insert into ivr_sessions values(?,?,?,?,?) on conflict(id) do update set step=excluded.step,at=excluded.at,payload=excluded.payload",
        sid,
        owner,
        t,
        step + 1,
        json.dumps(d),
    )
    q(
        "insert into ivr_events values(?,?,?,?,?)",
        sid,
        step,
        t,
        dest,
        json.dumps(response),
    )
    return response


def process_recording(m, form, sid, secret):
    rid = form.get("RecordingSid", "")
    account = form["AccountSid"]
    require(
        re.fullmatch("RE[a-fA-F0-9]{32}", rid)
        and re.fullmatch("AC[a-fA-F0-9]{32}", account)
    )
    with m.db() as q:
        rows = q("select payload,at from ivr_sessions where id=?", sid)
        require(rows)
        session = json.loads(rows[0]["payload"])
        if session["state"] == "deleted":
            return Response(status_code=204)
        require(session["state"] in ("record", "cleanup"))
        analyze = (
            session["state"] == "record"
            and now() - rows[0]["at"] < 600 * SECOND
            and os.getenv("IVR_RECORDING") == "consent"
        )
        session["state"] = "cleanup"
        q("update ivr_sessions set payload=? where id=?", json.dumps(session), sid)
    base = (
        "https://api.twilio.com/2010-04-01/Accounts/" + account + "/Recordings/" + rid
    )
    result = None
    deleted = False
    try:
        if analyze:
            with httpx.stream(
                "GET", base + ".wav", auth=(account, secret), timeout=8
            ) as r:
                r.raise_for_status()
                audio = bytearray()
                for part in r.iter_bytes():
                    if len(audio) + len(part) > 1000000:
                        raise ValueError()
                    audio.extend(part)
            draft = m.voice_draft(
                "", "data:audio/wav;base64," + base64.b64encode(audio).decode(), m.cats
            )
            if draft["confident"]:
                result = draft["description"][:450]
    except Exception:
        result = None
    finally:
        try:
            response = httpx.delete(base + ".json", auth=(account, secret), timeout=8)
            deleted = response.status_code in (204, 404)
        except httpx.HTTPError:
            pass
    with m.db() as q:
        if result:
            q(
                "insert into complaint_status_history values(?,?,?,?,?,?)",
                session["cid"],
                "Voice note",
                "Setu",
                "AI summary · " + result,
                now(),
                uid(),
            )
        if deleted:
            q(
                "update ivr_sessions set payload=? where id=?",
                json.dumps(dict(state="deleted")),
                sid,
            )
        else:
            m.log(q, "Setu", "Provider deletion pending " + session["cid"])
    return Response(status_code=204 if deleted else 503)


def provider(m, provider, raw, headers, step):
    recording = provider == "twilio-recording"
    if recording:
        provider = "twilio"
    base = os.getenv("IVR_WEBHOOK_BASE_URL", "").rstrip("/")
    require(
        not m.local_data()
        and provider in ("exotel", "twilio")
        and os.getenv("IVR_PROVIDER") == provider
        and base.startswith("https://")
    )
    params = parse_qsl(raw.decode("utf8", errors="replace"), keep_blank_values=True)
    form = dict(params)
    require(len(params) == len(form) and len(params) < 100)
    url = base + "/api/v1/ivr/" + provider + ("-recording" if recording else "")
    if provider == "twilio":
        secret = os.getenv("TWILIO_AUTH_TOKEN", "")
        data = (
            url
            + ("?step=" + str(step) if step else "")
            + "".join(k + form[k] for k in sorted(form))
        )
        sig = base64.b64encode(
            hmac.digest(secret.encode(), data.encode(), "sha1")
        ).decode()
        require(
            secret
            and form.get("AccountSid") == os.getenv("TWILIO_ACCOUNT_SID", "-")
            and hmac.compare_digest(sig, headers.get("x-twilio-signature", ""))
        )
        key = form.get("Digits", "")
    else:
        secret = os.getenv("EXOTEL_WEBHOOK_PASSWORD", "")
        expected = "Basic " + base64.b64encode(("nagar:" + secret).encode()).decode()
        require(
            len(secret) >= 24
            and secrets.compare_digest(expected, headers.get("authorization", ""))
        )
        key = form.get("DigitsPressed", "")
    if provider == "twilio" and not recording and step and form.get("RecordingUrl"):
        return Response("<Response><Hangup/></Response>", media_type="application/xml")
    require(form.get("CallSid") and (not step or key))
    sid = hmac.digest(
        secret.encode(), (provider + form["CallSid"]).encode(), "sha256"
    ).hex()
    if recording:
        return process_recording(m, form, sid, secret)
    owner = hmac.digest(
        secret.encode(), form.get("From", "anonymous").encode(), "sha256"
    ).hex()
    with m.db() as q:
        r = call(
            m,
            q,
            sid,
            owner,
            step,
            key,
            "Live" if os.getenv("IVR_LIVE") == "1" else "Provider test",
        )
    root = XML.Element("Response")
    if r["state"] == "record":
        XML.SubElement(root, "Say", language=r["lang"]).text = r["prompt"]
        XML.SubElement(
            root,
            "Record",
            maxLength="15",
            finishOnKey="#",
            timeout="4",
            recordingStatusCallback=url + "-recording",
            action=url + "?step=" + str(r["step"]),
        )
        XML.SubElement(root, "Hangup")
        return Response(XML.tostring(root), media_type="application/xml")
    node = (
        root
        if r["state"] == "end"
        else XML.SubElement(
            root,
            "Gather",
            numDigits=str(r["digits"]),
            action=url + "?step=" + str(r["step"]),
            timeout="10",
        )
    )
    XML.SubElement(node, "Say", language=r["lang"]).text = r["prompt"]
    XML.SubElement(root, "Hangup")
    return Response(XML.tostring(root), media_type="application/xml")
