import os, sqlite3, time, secrets, hashlib, json, math, difflib, threading
from pathlib import Path
from contextlib import contextmanager, ExitStack
from contextvars import ContextVar
from uuid import UUID
import re
from collections import Counter
from dotenv import load_dotenv
from fastapi import (
    BackgroundTasks,
    FastAPI,
    HTTPException,
    Depends,
    Header,
    APIRouter,
    Request,
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field
import httpx
from engine import wards, ward, index, Scenario, solve, model
from futurelab import compare
import kanpur
from copilot import Ask, answer
from vision import analyze, photo, voice_draft
import evidence
import signals, operations, sys, guide, camera, civic, fieldops
from typing import Literal

root = Path(__file__).resolve().parent
load_dotenv(root.parent.parent / ".env", interpolate=False)
mode = os.getenv("APP_ENV", "demo")
if os.getenv("VERCEL_ENV") in {"preview", "production"} and mode != "production":
    raise RuntimeError("Set APP_ENV=production for persistent Supabase storage")
demo = mode in ("demo", "hybrid")
hosted = mode != "demo"
project = (os.getenv("SUPABASE_URL") or "").rstrip("/")
publishable = os.getenv("SUPABASE_PUBLISHABLE_KEY") or ""
has_auth = bool(
    re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", project)
    and publishable.startswith("sb_publishable_")
)
trial = ContextVar("trial", default="")
cloud_identity = ContextVar("cloud_identity", default=False)


def local_data():
    return bool(guide.path.get()) or not hosted or (demo and not cloud_identity.get())


if hosted and not has_auth:
    raise RuntimeError("Check Supabase Auth settings")
if hosted:
    import psycopg
    from psycopg.rows import dict_row

    for k in (
        "DATABASE_URL",
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "ALLOWED_ORIGINS",
    ):
        if not os.getenv(k):
            raise RuntimeError("Missing " + k)


def now():
    return time.time_ns() // 1000


lock = threading.RLock()


@contextmanager
def db():
    with lock:
        if local_data():
            path = os.getenv("NAGAR_DB", str(root / "demo.db"))
            if guide.path.get():
                path = guide.path.get()
            elif trial.get():
                path += ".judge." + trial.get() + ".db"
            elif cloud_identity.get():
                path += "." + hashlib.sha256(project.encode()).hexdigest()[:16] + ".db"
            c = sqlite3.connect(path)
            c.row_factory = sqlite3.Row
            c.execute("pragma foreign_keys=on")
            c.execute("begin immediate")
        else:
            try:
                c = psycopg.connect(
                    os.environ["DATABASE_URL"],
                    row_factory=dict_row,
                    connect_timeout=5,
                    sslmode="require",
                    prepare_threshold=None,
                )
                c.execute("set local role nexus_api")
                c.execute("set local search_path=nagar")
                c.execute("set local statement_timeout='15s'")
                c.execute("select pg_advisory_xact_lock(812347)")
            except psycopg.Error:
                if "c" in locals():
                    c.close()
                raise HTTPException(503, "Database unavailable") from None

        def q(sql, *params):
            return (
                [dict(r) for r in cur]
                if (
                    cur := c.execute(
                        sql if local_data() else sql.replace("?", "%s"), params
                    )
                ).description
                else []
            )

        try:
            yield q
            c.commit()
        finally:
            c.close()


@contextmanager
def evidence_write(cid, kind, body, actor):
    if local_data() or not body:
        yield body
        return
    path = evidence.object_name(cid, kind)
    with db() as q:
        q("delete from evidence_permits where expires<now()")
        q(
            "insert into evidence_permits(object_name,uploader) values (?,?)",
            path,
            UUID(actor),
        )
    try:
        evidence.upload(path, body)
        yield path
    except Exception:
        try:
            evidence.remove(path)
        except HTTPException:
            pass
        raise


def link_media(q, cid, kind, path):
    if not local_data():
        q("delete from evidence_permits where object_name=?", path)
    q(
        "insert into complaint_media values(?,?,?) on conflict(id,kind) do update set body=excluded.body",
        cid,
        kind,
        path,
    )


def digest(name, pw):
    return hashlib.scrypt(
        pw.encode(), salt=("nagar:" + name).encode(), n=16384, r=8, p=1
    ).hex()


def log(q, user, event):
    q("insert into audit_logs values(?,?,?)", user, event, now())


def history(q, cid, status, user, note=""):
    q(
        "insert into complaint_status_history values(?,?,?,?,?,?)",
        cid,
        status,
        user,
        note,
        now(),
        secrets.token_hex(12),
    )
    log(q, user, cid + " " + status)
    signals.change(q, cid, status, local_data())


cats = [
    "Missed collection",
    "Waste outside home",
    "Overflowing bin",
    "Illegal dumping",
    "Road litter",
    "Blocked drain",
    "Foul smell",
    "Street cleaning",
    "Road damage",
    "Public transit",
    "Other civic issue",
]
roles = ["citizen", "worker", "officer", "admin"]


def init():
    if not demo and not guide.path.get():
        return
    with db() as q:
        for sql in (
            (root / "schema.sql").read_text()
            + ";"
            + (root / "operations.sql").read_text()
        ).split(";"):
            if sql.strip():
                q(sql)
        if cloud_identity.get() and not guide.path.get():
            for i, w in enumerate(wards):
                q(
                    "insert or ignore into collection_schedules values(?,?)",
                    w,
                    f"Demo · {7 + i:02}:00 IST",
                )
            return
        civic.seed(q)
        if q("select id from profiles"):
            return
        for name in roles + ["worker2", "worker3"]:
            q(
                "insert into profiles values(?,?,?)",
                name,
                name.rstrip("23"),
                None if guide.path.get() else digest(name, "Kanpur!2026"),
            )
        for i, w in enumerate(wards):
            q(
                "insert into collection_schedules values(?,?)",
                w,
                f"Daily · {7 + i:02}:00 IST",
            )
        for i in range(1, 4):
            q("insert into vehicles values(?,1)", i)
        for i, (x, y) in enumerate(
            [
                (80.302, 26.483),
                (80.314, 26.459),
                (80.347, 26.49),
                (80.36, 26.466),
                (80.284, 26.47),
                (80.326, 26.501),
                (80.341, 26.45),
                (80.32, 26.475),
            ]
        ):
            cid = "KN-" + str(201 + i)
            q(
                "insert into complaints(id,owner,category,description,x,y,ward,priority,status,created) values(?,?,?,?,?,?,?,?,?,?)",
                cid,
                "citizen",
                cats[i],
                [
                    "Morning pickup missed near park",
                    "Bags beside the gate",
                    "Full bin at crossing",
                    "Debris near market",
                    "Litter on service lane",
                    "Plastic covering grate",
                    "Odour near bins",
                    "Sweeping missed",
                ][i],
                x,
                y,
                ward(x, y),
                "High" if i in [2, 3, 5] else "Normal",
                "Submitted",
                now() - i * 15000000000,
            )
            history(q, cid, "Submitted", "citizen")


init()
if demo and has_auth and not hosted:
    context = cloud_identity.set(True)
    try:
        init()
    finally:
        cloud_identity.reset(context)
app = FastAPI(title="Nagar Nexus")
if hosted:

    @app.exception_handler(psycopg.Error)
    async def database_error(request, exc):
        return JSONResponse({"detail": "Database operation failed"}, 503)


api = APIRouter(prefix="/api/v1")
sessions = {}
hits = Counter()


@app.middleware("http")
async def guard(req: Request, call):
    key = (req.client.host if req.client else "-", int(time.time() / 60))
    hits[key] += 1
    if len(hits) > 5000:
        hits.clear()
    # Playwright runs all independent browser contexts through one loopback proxy.
    local_suite = (
        mode == "demo"
        and os.getenv("NAGAR_E2E") == "1"
        and key[0] in ("127.0.0.1", "::1")
    )
    if hits[key] > (960 if local_suite else 240):
        return JSONResponse({"detail": "Slow down"}, 429)
    if req.method == "POST":
        if not req.headers.get("content-length", "").isdigit() or int(
            req.headers.get("content-length", "0")
        ) > (17000000 if req.url.path == "/api/v1/complaints" else 4700000):
            return JSONResponse({"detail": "Upload limit 3 MB"}, 413)
    # JWT shape selects an isolated data store. Supabase authenticates every such request.
    scope = req.headers.get("x-nagar-trial", "")
    if hosted and (scope or req.url.path.rstrip("/") == "/api/v1/guide" or req.headers.get("authorization","").startswith("Bearer guide-")):
        return JSONResponse({"detail":"Authentication required"},403)
    if re.fullmatch("[a-f0-9]{64}", scope):
        return await guide.dispatch(sys.modules[__name__], req, call, scope)
    if req.url.path.rstrip("/") == "/api/v1/guide":
        hits[("launch", key)] += 1
        if scope or hits[("launch", key)] > 12:
            return JSONResponse(
                {"detail": "Please wait before starting another demo."}, 429
            )
    if scope and (
        not demo
        or not re.fullmatch("[a-f0-9]{32}", scope)
        or "." in req.headers.get("authorization", "")
    ):
        return JSONResponse({"detail": "Invalid demo scope"}, 403)
    trial_token = trial.set(scope)
    authorization = evidence.session.set(req.headers.get("authorization", ""))
    context = cloud_identity.set(
        not demo or req.headers.get("authorization", "").count(".") == 2
    )
    try:
        res = await call(req)
    finally:
        cloud_identity.reset(context)
        evidence.session.reset(authorization)
        trial.reset(trial_token)
    res.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Request-ID": secrets.token_hex(8),
            "X-Content-Type-Options": "nosniff",
        }
    )
    return res


app.add_middleware(
    CORSMiddleware,
    allow_origins=(
        os.getenv("ALLOWED_ORIGINS") or "http://localhost:3000,http://127.0.0.1:3000"
    ).split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["authorization", "content-type", "x-nagar-trial"],
)


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse(
        {"detail": "Check fields, photo size and Kanpur coordinates"}, 422
    )


def check(ok, msg="Access denied", code=403):
    if not ok:
        raise HTTPException(code, msg)


class Login(BaseModel, extra="forbid"):
    name: str = Field(pattern="^[a-z0-9_.@-]{3,80}$")
    password: str = Field(min_length=8, max_length=100)


@api.post("/auth/{mode}")
def login(mode: str, b: Login):
    check(demo and not cloud_identity.get() and mode in ["login", "register"])
    if trial.get():
        check(
            mode == "login"
            and b.name in {"citizen", "worker", "officer", "admin"}
            and b.password == "Kanpur!2026",
            "Use a seeded account",
            403,
        )
        init()
    h = digest(b.name, b.password)
    with db() as q:
        if mode == "register":
            check(
                not q("select id from profiles where id=?", b.name), "Name taken", 409
            )
            q("insert into profiles values(?,?,?)", b.name, "citizen", h)
        rows = q("select * from profiles where id=?", b.name)
        check(
            rows and secrets.compare_digest(rows[0]["password"], h),
            "Invalid credentials",
            401,
        )
        token = secrets.token_urlsafe(32)
        sessions[(trial.get(), token)] = (b.name, time.time() + 7200)
        log(q, b.name, mode)
        return {"token": token}


def identity(authorization: str = Header("")):
    check(authorization.startswith("Bearer "), "Sign in required", 401)
    token = authorization[7:]
    if not hosted and guide.path.get():
        name = token.removeprefix("guide-")
        check(name in roles)
        return {"id": name, "role": name}
    if not cloud_identity.get() and demo:
        name, end = sessions.get((trial.get(), token), ("", 0))
        check(end > time.time(), "Session expired", 401)
    else:
        check(has_auth, "Supabase sign-in unavailable", 401)
        try:
            for attempt in range(2):
                try:
                    r = httpx.get(
                        project + "/auth/v1/user",
                        headers={
                            "apikey": publishable,
                            "Authorization": authorization,
                        },
                        timeout=16,
                    )
                    break
                except httpx.TransportError:
                    if attempt:
                        raise
            r.raise_for_status()
            name = str(UUID(r.json()["id"]))
        except httpx.TransportError:
            raise HTTPException(503, "Authentication service unavailable") from None
        except Exception:
            raise HTTPException(401, "Cannot verify session")
    with db() as q:
        if not demo or cloud_identity.get():
            q(
                "insert into profiles(id,role) values(?,'citizen') on conflict do nothing",
                name,
            )
        user = q("select id,role from profiles where id=?", name)[0]
        if user["role"] == "officer":
            scope = q("select ward from operator_wards where actor=?", name)
            if scope:
                user["scope"] = scope[0]["ward"]
        return user


User = Depends(identity)


def staff(u):
    return u["role"] in ["officer", "admin"]


def historical_fixture(c):
    # The two pre-guide acceptance runs were explicitly retained for audit.
    return (
        c.get("id") in {"KN-7889DAA2", "KN-3314D174"}
        and c.get("status") == "Resolved"
        and "synthetic" in c.get("description", "").lower()
    )


def visible(u, c):
    if historical_fixture(c):
        return False
    if staff(u):
        return signals.permitted(u, c["ward"])
    return (c["worker"] if u["role"] == "worker" else c["owner"]) == u["id"]


def cases(q):
    rows = q(
        "select c.*,i.channel from complaints c left join case_intake i on c.id=i.id order by c.created desc"
    )
    return [row for row in rows if not historical_fixture(row)]


def scores(rows):
    out = []
    for w in sorted({c["ward"] for c in rows}):
        a = [c for c in rows if c["ward"] == w and c["status"] != "Rejected"]
        tasks = [c for c in a if c["worker"]]
        metrics = (
            [
                sum(
                    c["status"] in ["Completed", "Citizen Verification", "Resolved"]
                    for c in tasks
                )
                / len(tasks),
                sum(c["status"] == "Resolved" for c in a) / len(a),
                1
                - sum(
                    c["category"] in cats[1:5] and c["status"] != "Resolved" for c in a
                )
                / len(a),
                1 - sum(bool(c["duplicate"]) for c in a) / len(a),
                1 - sum(c["category"] == "Illegal dumping" for c in a) / len(a),
            ]
            if tasks
            else []
        )
        out.append(dict(ward=w, metrics=metrics, score=index(metrics)))
    return out


@api.post("/guide")
def start_guide():
    check(not hosted)
    return guide.create(sys.modules[__name__])


@api.get("/health")
def health():
    return dict(
        demo=demo,
        hosted=hosted,
        supabase=has_auth,
        vision=bool(os.getenv("GEMINI_API_KEY")),
        categories=cats,
    )


@api.get("/complaints")
def dashboard(u=User):
    with db() as q:
        rows = (
            cases(q)
            if staff(u)
            else q(
                (
                    "select * from complaints where worker=? order by created desc"
                    if u["role"] == "worker"
                    else "select * from complaints where owner=? order by created desc"
                ),
                u["id"],
            )
        )
        rows = [r for r in rows if visible(u, r)]
        result = []
        by_id = {c["id"]: c for c in rows}
        for c in rows:
            c.update(history=[], photos=[])
        if rows:
            for a in q("select id,quality,channel,deadline,lang from case_intake"):
                if a["id"] in by_id:
                    by_id[a["id"]].update(a)
            condition = (
                ""
                if staff(u)
                else (
                    " where c.worker=?" if u["role"] == "worker" else " where c.owner=?"
                )
            )
            args = [] if staff(u) else [u["id"]]
            for h in q(
                "select h.id,h.status,h.note,h.at from complaint_status_history h join complaints c on c.id=h.id"
                + condition
                + " order by h.at",
                *args,
            ):
                if h["id"] not in by_id:
                    continue
                by_id[h.pop("id")]["history"].append(h)
            for f in q(
                "select m.id,m.kind from complaint_media m join complaints c on c.id=m.id"
                + condition,
                *args,
            ):
                if f["id"] not in by_id:
                    continue
                if staff(u) or not f["kind"].startswith("support"):
                    by_id[f["id"]]["photos"].append(f["kind"])
        civic.enrich(q, rows)
        for c in rows:
            for k in ["owner", "request", "fingerprint", "location"]:
                c.pop(k, None)
            if not staff(u):
                c.pop("duplicate")
            result.append(c)
        return dict(
            asOf=now() // 1000,
            user=u,
            cases=result,
            schedules=q("select * from collection_schedules")
            if local_data()
            else [
                dict(ward=s["ward"], slot=s["slot"][9:])
                for s in q("select * from collection_schedules")
                if s["slot"].startswith("Verified:")
            ],
            vehicles=q("select * from vehicles"),
            workers=q("select id from profiles where role='worker' order by id")
            if staff(u)
            else [],
            scores=scores(rows) if staff(u) else [],
            trend=q("select * from cleanliness_scores order by at desc limit 100")
            if staff(u) and not u.get("scope") and (rows or local_data())
            else [],
            audit=q("select * from audit_logs order by at desc limit 50")
            if u["role"] == "admin"
            else [],
            people=q("select id,role from profiles") if u["role"] == "admin" else [],
        )


@api.get("/media/{cid}/{kind}")
def media(cid: str, kind: str, u=User):
    with db() as q:
        rows = q("select * from complaints where id=?", cid)
        check(rows and visible(u, rows[0]))
        check(staff(u) or not kind.startswith("support"))
        records = q("select body from complaint_media where id=? and kind=?", cid, kind)
        check(records, "Photograph not found", 404)
        if local_data():
            return records
        return [{"url": evidence.signed(records[0]["body"]), "expiresIn": evidence.TTL}]


class VoiceRequest(BaseModel):
    text: str = Field("", max_length=1000)
    audio: str = Field("", max_length=4200000)
    consent: bool = False


@api.post("/voice")
def voice(b: VoiceRequest, u=User):
    check(u["role"] == "citizen")
    check(
        b.consent and bool(b.audio) != bool(b.text.strip()),
        "Choose a voice source and allow AI analysis",
        422,
    )
    guide.budget(sys.modules[__name__])
    return voice_draft(b.text, b.audio, cats)


class Report(BaseModel):
    asset: str = Field("", max_length=40)
    share: bool = False
    channel: Literal["Web", "Voice", "Transit", "Camera"] = "Web"
    language: Literal["en", "hi"] = "en"
    images: list[str] = Field(default_factory=list, max_length=4)
    x: float = Field(ge=80.26, le=80.40)
    y: float = Field(ge=26.425, le=26.535)
    category: str
    description: str = Field(min_length=4, max_length=1000)
    image: str | None = Field(None, max_length=4300000)
    consent: bool = False
    request: str = Field(min_length=8, max_length=80)


@api.post("/complaints")
def submit(b: Report, u=User):
    if b.channel == "Camera":
        check(
            u["role"] == "citizen"
            or (staff(u) and signals.permitted(u, kanpur.ward(b.x, b.y)))
        )
        check(
            b.images
            and not b.asset
            and b.category in ("Road litter", "Illegal dumping", "Overflowing bin"),
            "Check waste category and photo",
            422,
        )
    else:
        check(u["role"] == "citizen")
    check(
        b.category in cats and len(b.description.strip()) >= 4, "Invalid complaint", 422
    )
    name = u["id"]
    with db() as q:
        existing = q(
            "select id from complaints where owner=? and request=?", name, b.request
        )
        if existing:
            return existing[0]
    originals = ([b.image] if b.image else []) + b.images
    check(
        len(originals) <= 4 and all(0 < len(x) <= 4133400 for x in originals),
        "Attach up to four photos of 3 MB each",
        422,
    )
    processed = [photo(x) for x in originals]
    fp = processed[0][1] if processed else None
    images = [x for x, _ in processed]
    if b.consent and images:
        guide.budget(sys.modules[__name__])
    assessment = analyze(images) if b.consent and images else None
    cid = "KN-" + secrets.token_hex(4).upper()
    with ExitStack() as stack:
        stored = {
            kind: stack.enter_context(evidence_write(cid, kind, img, name))
            for kind, img in zip(["before", "before2", "before3", "before4"], images)
        }
        q = stack.enter_context(db())
        existing = q(
            "select id from complaints where owner=? and request=?", name, b.request
        )
        if existing:
            if stored and not local_data():
                for path in stored.values():
                    evidence.remove(path)
                    q("delete from evidence_permits where object_name=?", path)
            return existing[0]
        dup = next(
            (
                c["id"]
                for c in cases(q)
                if c["category"] == b.category
                and c["status"] not in ("Rejected", "Resolved")
                and c["ward"] == kanpur.ward(b.x, b.y)
                and now() - c["created"] < 172800000000
                and math.hypot((c["x"] - b.x) * 99000, (c["y"] - b.y) * 111000) < 200
                and (
                    difflib.SequenceMatcher(
                        None, b.description.lower(), c["description"].lower()
                    ).ratio()
                    > 0.65
                    or fp
                    and c["fingerprint"]
                    and sum(a != z for a, z in zip(fp, c["fingerprint"])) < 6
                )
            ),
            None,
        )
        q(
            "insert into complaints(id,owner,category,description,x,y,ward,priority,status,created,assessment,fingerprint,duplicate,request) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            cid,
            name,
            b.category,
            b.description,
            b.x,
            b.y,
            kanpur.ward(b.x, b.y),
            "High" if b.category == "Blocked drain" else "Normal",
            "Submitted",
            now(),
            json.dumps(assessment) if assessment else None,
            fp,
            dup,
            b.request,
        )
        if b.asset:
            civic.attach(q, cid, b.asset, b.x, b.y)
        if b.share:
            q("insert into shared_cases values(?)", cid)
        for im in images:
            q(
                "insert into proof_hashes values(?,?) on conflict do nothing",
                cid,
                civic.digest(im),
            )
        for kind, path in stored.items():
            link_media(q, cid, kind, path)
        signals.intake(
            q,
            cid,
            "Transit" if b.category == "Public transit" else b.channel,
            b.language,
            "Selected pin",
        )
        history(q, cid, "Submitted", name)
        return dict(id=cid)


flow = {
    "Submitted": ["Under Review", "Escalated"],
    "Under Review": ["Verified", "Rejected", "Escalated"],
    "Verified": ["Assigned"],
    "Assigned": ["In Progress"],
    "In Progress": ["Completed"],
    "Completed": ["Citizen Verification", "Reopened"],
    "Citizen Verification": ["Resolved", "Disputed"],
    "Disputed": ["Reopened"],
    "Reopened": ["Under Review"],
    "Escalated": ["Under Review"],
}


class Update(BaseModel):
    status: str
    note: str = Field("", max_length=500)
    worker: str = ""
    vehicle: int = 1
    priority: str = "Normal"
    image: str | None = None


@api.post("/complaints/{cid}/status")
def update(cid: str, b: Update, tasks: BackgroundTasks, u=User):
    t = b.status
    img = None
    slot = "after"
    if t == "Completed":
        with db() as q:
            rows = q("select * from complaints where id=?", cid)
            check(u["role"] == "worker" and rows and visible(u, rows[0]))
            check(rows[0]["status"] == "In Progress", "Invalid transition", 409)
            if q("select id from complaint_media where id=? and kind='after'", cid):
                slot = "cleanup" + civic.uid()
        img, _ = photo(b.image)
        check(img, "Add cleanup evidence", 422)
    with evidence_write(cid, slot, img, u["id"]) as stored, db() as q:
        rows = q("select * from complaints where id=?", cid)
        check(rows and visible(u, rows[0]))
        c = rows[0]
        check(t in flow.get(c["status"], []), "Invalid transition", 409)
        check(
            u["role"] == "worker"
            if t in ["In Progress", "Completed"]
            else u["role"] == "citizen"
            if t in ["Resolved", "Disputed"]
            else staff(u)
        )
        if t in ["Rejected", "Disputed", "Reopened"]:
            check(b.note.strip(), "Explain the decision", 422)
        if t == "Verified":
            check(
                not q(
                    "select id from drone_inspections where cid=? and state='Pending'",
                    cid,
                ),
                "Review the inspection first",
                409,
            )
        if t == "Verified":
            check(b.priority in ["High", "Normal"])
            q("update complaints set priority=? where id=?", b.priority, cid)
        if t == "Citizen Verification":
            check(
                not c["owner"].startswith("sensor:"),
                "Verify using a fresh bin reading",
                409,
            )
        if t in ("Resolved", "Citizen Verification"):
            check(
                not q(
                    "select id from rain_checks where cid=? and state in ('Due','Review')",
                    cid,
                ),
                "Finish the rain inspection first",
                409,
            )
        if t == "Assigned":
            civic.assignment(q, c)
            check(
                q("select id from profiles where role='worker' and id=?", b.worker)
                and q("select id from vehicles where id=? and available=1", b.vehicle),
                "Unavailable team",
                422,
            )
            q(
                "update complaints set worker=?,vehicle=? where id=?",
                b.worker,
                b.vehicle,
                cid,
            )
        if t == "Completed":
            q("delete from field_positions where id=?", cid)
            previous = q(
                "select body from complaint_media where id=? and kind='after'", cid
            )
            if previous:
                # A later cleanup has its own immutable photo slot.
                check(
                    not local_data() or previous[0]["body"] != img,
                    "Provide new cleanup evidence",
                    422,
                )
            link_media(q, cid, slot, stored)
            q(
                "insert into proof_hashes values(?,?) on conflict do nothing",
                cid,
                civic.digest(img),
            )
            civic.on_cleanup(q, c, img)
        q("update complaints set status=? where id=?", t, cid)
        history(q, cid, t, u["id"], b.note)
        score = next(x for x in scores(cases(q)) if x["ward"] == c["ward"])
        if score["score"] != None:
            q(
                "insert into cleanliness_scores values(?,?,?)",
                c["ward"],
                score["score"],
                now(),
            )
        if (
            not local_data()
            and t in ("Assigned", "Completed", "Resolved", "Escalated")
            and os.getenv("ALERT_DELIVERY_MODE") == "consented-desk"
            and not c["owner"].startswith(("ivr:", "sensor:"))
        ):
            operations.enqueue(q, cid, t, c["ward"])
            tasks.add_task(operations.deliver, sys.modules[__name__])
    return dict(status=t)


@api.get("/ready")
def ready():
    try:
        with db() as q:
            q("select id from field_positions limit 0")
            q("select id from complaints limit 0")
            q("select id from rain_checks limit 0")
        return dict(ready=True, mode=mode, streets=len(kanpur.edges))
    except Exception:
        raise HTTPException(503, "Database or migration unavailable") from None


@api.post("/futurelab")
def futurelab(b: Scenario, u=User):
    check(staff(u))
    with db() as q:
        rows = [
            c
            for c in cases(q)
            if visible(u, c)
            and c["status"]
            not in ("Resolved", "Rejected", "Completed", "Citizen Verification")
        ]
        distinct = {x["cid"] for x in q("select cid from separate_reports")}
        rows = [c for c in rows if not c["duplicate"] or c["id"] in distinct]
        fleet = [
            v["id"] for v in q("select id from vehicles where available=1 order by id")
        ]
        b.workers = min(
            b.workers, len(q("select id from profiles where role='worker'"))
        )
        if b.include_sky:
            camera.scenario(q, rows)
    rows = signals.equitable_order(rows)
    result = compare(b, rows, fleet)
    with db() as q:
        q(
            "insert into simulation_runs values(?,?,?,?)",
            u["id"],
            b.model_dump_json(),
            json.dumps(result),
            now(),
        )
        if not u.get("scope"):
            result["transit"] = operations.transit.disruption(q, b, rows, True, demo=local_data())
        log(q, u["id"], "FutureLab comparison")
    return result


@api.post("/preview")
def preview(b: Scenario):
    _, state = model(
        b, [{"category": "Missed collection"}, {"category": "Blocked drain"}], False
    )
    return state


@api.post("/simulation/run")
def run(b: Scenario, u=User):
    check(staff(u) or u["role"] == "worker")
    with db() as q:
        active = [
            c
            for c in cases(q)
            if visible(u, c)
            and c["status"]
            in [
                "Submitted",
                "Under Review",
                "Verified",
                "Assigned",
                "In Progress",
                "Reopened",
                "Escalated",
                "Disputed",
            ]
        ]
        fleet = q("select id from vehicles where available=1 order by id")
        b.vehicles = min(b.vehicles, len(fleet))
        b.workers = min(
            b.workers, len(q("select id from profiles where role='worker'"))
        )
        if u["role"] == "worker":
            b.vehicles = b.workers = min(1, b.vehicles, b.workers)
    result = {}
    active = signals.equitable_order(active)
    for k in ["before", "after"]:
        graph, state = model(b, active, k == "after")
        plan = solve(graph, b, active[:80])
        for r in plan["routes"]:
            r["vehicle"] = (
                fleet[r["vehicle"] - 1]["id"] if staff(u) else active[0]["vehicle"]
            )
        plan["unserved"] += [c["id"] for c in active[80:]]
        result[k] = {**state, **plan}
    with db() as q:
        q(
            "insert into simulation_runs values(?,?,?,?)",
            u["id"],
            b.model_dump_json(),
            json.dumps(result),
            now(),
        )
        log(q, u["id"], "Simulation")
    return result


@api.post("/roles/{name}/{role}")
def change(name: str, role: str, u=User):
    check(not guide.path.get() or name not in roles)
    check(u["role"] == "admin" and name != u["id"] and role in roles)
    with db() as q:
        check(
            not name.startswith(("ivr:", "sensor:"))
            and q("select id from profiles where id=?", name)
        )
        q("update profiles set role=? where id=?", role, name)
        log(q, u["id"], name + " → " + role)
    return True


weather_cache = {}


@api.get("/weather")
def weather(u=User):
    check(staff(u))
    if weather_cache and now() - weather_cache["at"] < 900000000:
        return weather_cache.copy()
    try:
        r = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params=dict(
                latitude=26.48,
                longitude=80.33,
                daily="precipitation_sum",
                hourly="temperature_2m",
                current="temperature_2m",
                timezone="Asia/Kolkata",
                forecast_days=1,
            ),
            timeout=16,
        )
        r.raise_for_status()
        payload = r.json()
        day = payload["daily"]
        temperatures = [float(x) for x in payload["hourly"]["temperature_2m"]]
        current = float(payload["current"]["temperature_2m"])
        if len(temperatures) != 24 or not all(
            math.isfinite(x) for x in [current, *temperatures]
        ):
            raise ValueError()
        rain = float(day["precipitation_sum"][0])
        if not 0 <= rain <= 300:
            raise ValueError()
        weather_cache.update(
            at=now(),
            date=day["time"][0],
            rain=rain,
            temperature=current,
            low=min(temperatures),
            high=max(temperatures),
        )
        return weather_cache.copy()
    except Exception:
        raise HTTPException(503, "Weather unavailable. Use manual rainfall.")


@api.post("/vehicles/{vid}/{available}")
def fleet_update(vid: int, available: bool, u=User):
    check(u["role"] == "admin")
    with db() as q:
        check(q("select id from vehicles where id=?", vid), "Vehicle missing", 404)
        if not available:
            check(
                not q(
                    "select id from complaints where vehicle=? and status in ('Assigned','In Progress')",
                    vid,
                ),
                "Finish active work first",
                409,
            )
        q("update vehicles set available=? where id=?", int(available), vid)
        log(q, u["id"], f"V{vid} available {available}")
    return True


@api.post("/logout")
def logout(authorization: str = Header(""), u=User):
    if demo:
        sessions.pop((trial.get(), authorization[7:]), None)
    with db() as q:
        log(q, u["id"], "Sign out")
    return True


@api.post("/copilot")
def ask(b: Ask, u=User):
    with db() as q:
        rows = [c for c in cases(q) if visible(u, c)]
        fleet = (
            [
                v["id"]
                for v in q("select id from vehicles where available=1 order by id")
            ]
            if staff(u)
            else []
        )
        workers = (
            len(q("select id from profiles where role='worker'")) if staff(u) else 0
        )
    if b.cloud:
        guide.budget(sys.modules[__name__])
    return answer(b, rows, fleet, workers, staff(u))


class Coordinate(BaseModel):
    x: float = Field(ge=80.26, le=80.4)
    y: float = Field(ge=26.425, le=26.535)


class Fix(Coordinate):
    accuracy: float = Field(ge=0, le=500)


@api.post("/complaints/{cid}/road")
def street_route(cid: str, b: Coordinate, u=User):
    with db() as q:
        rows = q("select * from complaints where id=?", cid)
        check(rows and visible(u, rows[0]) and (staff(u) or u["role"] == "worker"))
        dest = rows[0]
    return kanpur.route((b.x, b.y), (dest["x"], dest["y"]))


@api.post("/complaints/{cid}/position")
def share(cid: str, b: Fix, u=User):
    check(u["role"] == "worker")
    with db() as q:
        check(
            q(
                "select id from complaints where id=? and worker=? and status in ('Assigned','In Progress')",
                cid,
                u["id"],
            )
        )
        q("delete from field_positions where at<? or id=?", now() - 300000000, cid)
        q(
            "insert into field_positions values(?,?,?,?,?,?)",
            cid,
            u["id"],
            b.x,
            b.y,
            b.accuracy,
            now(),
        )
    return True


@api.post("/complaints/{cid}/stop")
def stop_sharing(cid: str, u=User):
    check(u["role"] == "worker")
    with db() as q:
        q("delete from field_positions where id=? and worker=?", cid, u["id"])
    return True


@api.get("/positions")
def positions(u=User):
    check(staff(u))
    with db() as q:
        q("delete from field_positions where at<?", now() - 300000000)
        return q(
            "select f.id,c.vehicle,f.x,f.y,f.accuracy,f.at from field_positions f join complaints c on c.id=f.id and c.worker=f.worker where c.status in ('Assigned','In Progress') and (?='' or c.ward=?) order by f.at desc",
            u.get("scope", ""),
            u.get("scope", ""),
        )


river_cache = {}


@api.get("/river")
def river(u=User):
    if river_cache and now() - river_cache["at"] < 3600000000:
        return river_cache.copy()
    try:
        r = httpx.get(
            "https://flood-api.open-meteo.com/v1/flood",
            params=dict(
                latitude=26.48,
                longitude=80.36,
                daily="river_discharge",
                forecast_days=3,
            ),
            timeout=12,
        )
        r.raise_for_status()
        payload = r.json()
        days = payload["daily"]
        values = [float(x) for x in days["river_discharge"]]
        if (
            len(values) != 3
            or len(days["time"]) != 3
            or not all(math.isfinite(x) and x >= 0 for x in values)
        ):
            raise ValueError()
        river_cache.update(
            at=now(),
            dates=days["time"],
            flow=values,
            lat=payload["latitude"],
            lon=payload["longitude"],
        )
        return river_cache.copy()
    except Exception:
        raise HTTPException(503, "River forecast unavailable") from None


civic.install(sys.modules[__name__])
fieldops.install(sys.modules[__name__])
camera.install(sys.modules[__name__])
operations.install(sys.modules[__name__])
app.include_router(api)
