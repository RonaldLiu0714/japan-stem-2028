"""Build the offline guide and queryable SQLite snapshot from reviewed JSON.

Usage:
  python3 build.py           validate, then write data/admissions.sqlite and dist/index.html
  python3 build.py --check   validate only (used by CI)
"""
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL_RE = re.compile(r"^https?://\S+$")
ROUTE_REQUIRED = ("school", "unit", "route", "year", "status", "match", "sources")
SYLLABUS_REQUIRED = ("subject", "ja", "zh", "page", "url", "checked")
CALENDAR_REQUIRED = ("date", "type", "note", "url", "school")
TUITION_REQUIRED = ("school", "annual", "entrance", "basis")
SCORE_PARTS = {"jp": 400, "jpw": 50, "math": 200, "phy": 100, "chem": 100}
CLOSED = ("停招", "不適用")

# Standardised research-direction tags, derived from the free-text `field`.
# Order matters only for display; a record can carry several tags.
TAG_RULES = (
    ("機械", ("機械",)),
    ("電氣電子", ("電氣", "電気", "電子")),
    ("情報", ("情報", "計算機", "電腦", "計算科學", "媒體", "數理")),
    ("通信", ("通信",)),
    ("半導體", ("半導體", "半導体")),
    ("材料", ("材料",)),
    ("物理・應用物理", ("物理", "光學")),
    ("化學", ("化學", "化学")),
    ("控制・系統", ("控制", "系統", "智能", "システム", "AI")),
    ("航空", ("航空",)),
    ("跨域・入學後分流", ("跨域", "融合", "全域", "進學選擇", "分流", "公告範圍")),
)


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def key(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:16]


def derive_tags(field):
    text = field or ""
    tags = [tag for tag, words in TAG_RULES if any(w in text for w in words)]
    return tags or ["其他"]


def derive_sessions(eju_text):
    """Which EJU sittings the record text mentions (heuristic, shown as a hint only)."""
    text = eju_text or ""
    sessions = []
    if re.search(r"6\s*月|/6\b|6 或|6或", text):
        sessions.append("6月")
    if re.search(r"11\s*月|/11\b|或\s*11|或11", text):
        sessions.append("11月")
    return sessions


def check_date(value, ctx, errors):
    if not isinstance(value, str) or not DATE_RE.match(value):
        errors.append(f"{ctx}: invalid date format {value!r} (expected YYYY-MM-DD)")
        return
    try:
        date.fromisoformat(value)
    except ValueError:
        errors.append(f"{ctx}: non-existent calendar date {value!r}")


def check_url(value, ctx, errors):
    if not isinstance(value, str) or not URL_RE.match(value):
        errors.append(f"{ctx}: invalid URL {value!r}")


def check_thresholds(value, ctx, errors):
    """thresholds = [[{label, parts, min}, ...], ...]; any alternative set may pass."""
    if value is None:
        return
    if not isinstance(value, list) or not value:
        errors.append(f"{ctx}.thresholds: must be a non-empty list of alternative sets")
        return
    for a, alt in enumerate(value):
        if not isinstance(alt, list) or not alt:
            errors.append(f"{ctx}.thresholds[{a}]: must be a non-empty list of conditions")
            continue
        for c, cond in enumerate(alt):
            cctx = f"{ctx}.thresholds[{a}][{c}]"
            parts = cond.get("parts") if isinstance(cond, dict) else None
            if not parts or any(p not in SCORE_PARTS for p in parts):
                errors.append(f"{cctx}: parts must be a subset of {sorted(SCORE_PARTS)}")
                continue
            ceiling = sum(SCORE_PARTS[p] for p in parts)
            if not isinstance(cond.get("min"), int) or not (0 < cond["min"] <= ceiling):
                errors.append(f"{cctx}: min must be an int in 1..{ceiling}")
            if not cond.get("label"):
                errors.append(f"{cctx}: missing label")


def validate(routes, syllabus, calendar, tuition):
    errors = []
    checked_dates = []
    seen_routes = set()
    for i, r in enumerate(routes):
        ctx = f"admissions[{i}] ({r.get('school', '?')} / {r.get('unit', '?')})"
        for field in ROUTE_REQUIRED:
            if r.get(field) in (None, "", []):
                errors.append(f"{ctx}: missing required field {field!r}")
        if not isinstance(r.get("year"), int) or not (2024 <= r["year"] <= 2032):
            errors.append(f"{ctx}: invalid year {r.get('year')!r}")
        rid = r["id"]
        if rid in seen_routes:
            errors.append(f"{ctx}: duplicate route id {rid}")
        seen_routes.add(rid)
        check_thresholds(r.get("thresholds"), ctx, errors)
        for j, s in enumerate(r.get("sources") or []):
            sctx = f"{ctx}.sources[{j}]"
            if not s.get("title"):
                errors.append(f"{sctx}: missing title")
            check_url(s.get("url"), sctx, errors)
            if s.get("checked"):
                check_date(s["checked"], sctx, errors)
                checked_dates.append(s["checked"])
        for j, e in enumerate(r.get("events") or []):
            ectx = f"{ctx}.events[{j}]"
            check_date(e.get("date"), ectx, errors)
            if not e.get("type") or not e.get("note"):
                errors.append(f"{ectx}: missing type or note")

    seen_syllabus = set()
    for i, item in enumerate(syllabus):
        ctx = f"eju[{i}] ({item.get('subject', '?')} / {item.get('ja', '?')})"
        for field in SYLLABUS_REQUIRED:
            if item.get(field) in (None, ""):
                errors.append(f"{ctx}: missing required field {field!r}")
        sid = item["id"]
        if sid in seen_syllabus:
            errors.append(f"{ctx}: duplicate syllabus id {sid}")
        seen_syllabus.add(sid)
        check_url(item.get("url"), ctx, errors)
        if item.get("sample"):
            check_url(item["sample"], f"{ctx}.sample", errors)
        if item.get("revisionSource"):
            check_url(item["revisionSource"], f"{ctx}.revisionSource", errors)
        check_date(item.get("checked"), ctx, errors)
        if isinstance(item.get("checked"), str) and DATE_RE.match(item["checked"]):
            checked_dates.append(item["checked"])

    for i, ev in enumerate(calendar):
        ctx = f"calendar[{i}]"
        for field in CALENDAR_REQUIRED:
            if ev.get(field) in (None, ""):
                errors.append(f"{ctx}: missing required field {field!r}")
        check_date(ev.get("date"), ctx, errors)
        check_url(ev.get("url"), ctx, errors)

    schools = {r["school"] for r in routes}
    seen_tuition = set()
    for i, t in enumerate(tuition):
        ctx = f"tuition[{i}] ({t.get('school', '?')})"
        for field in TUITION_REQUIRED:
            if t.get(field) in (None, ""):
                errors.append(f"{ctx}: missing required field {field!r}")
        for field in ("annual", "entrance"):
            if not isinstance(t.get(field), int) or t[field] <= 0:
                errors.append(f"{ctx}: {field} must be a positive int (JPY)")
        if t.get("school") in seen_tuition:
            errors.append(f"{ctx}: duplicate school")
        seen_tuition.add(t.get("school"))
        if t.get("school") not in schools:
            errors.append(f"{ctx}: school not found in admissions.json")
        if t.get("url"):
            check_url(t["url"], ctx, errors)
        if t.get("checked"):
            check_date(t["checked"], ctx, errors)
            checked_dates.append(t["checked"])

    if errors:
        raise SystemExit("Validation failed:\n  - " + "\n  - ".join(errors))
    if not checked_dates:
        raise SystemExit("Validation failed: no checked dates found in data files")
    return max(checked_dates)


def main():
    check_only = "--check" in sys.argv[1:]
    routes = read("admissions.json")
    syllabus = read("eju.json")
    calendar = read("calendar.json")
    tuition = read("tuition.json")
    for route in routes:
        route["id"] = key(route["school"], route["unit"], route["route"], route["year"])
        route["tags"] = derive_tags(route.get("field"))
        route["ejuSessions"] = derive_sessions(route.get("eju"))
    for item in syllabus:
        item.setdefault("id", key(item["subject"], item["ja"], item["page"]))

    latest_checked = validate(routes, syllabus, calendar, tuition)
    y, m, d = latest_checked.split("-")
    checked_dot = f"{y}.{m}.{d}"
    checked_zh = f"{y} 年 {int(m)} 月 {int(d)} 日"

    if check_only:
        print(f"OK: {len(routes)} routes, {len(syllabus)} syllabus items, {len(calendar)} calendar events, "
              f"{len(tuition)} tuition records (latest checked: {latest_checked})")
        return

    snapshot = DATA / "admissions.sqlite.tmp"
    snapshot.unlink(missing_ok=True)
    with sqlite3.connect(snapshot) as db:
        db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE routes(id TEXT PRIMARY KEY, school TEXT, unit TEXT, route TEXT, year INTEGER,
              status TEXT, field TEXT, tags TEXT, eligibility TEXT, eju TEXT, ejuSessions TEXT, thresholds TEXT,
              english TEXT, selection TEXT, quota TEXT, deadline TEXT, match TEXT);
            CREATE TABLE sources(route_id TEXT REFERENCES routes, title TEXT, url TEXT, section TEXT, checked TEXT);
            CREATE TABLE events(route_id TEXT REFERENCES routes, date TEXT, type TEXT, note TEXT);
            CREATE TABLE syllabus(id TEXT PRIMARY KEY, subject TEXT, ja TEXT, zh TEXT, page TEXT, version TEXT,
              change TEXT, url TEXT, sample TEXT, note TEXT, revisionSource TEXT, checked TEXT);
            CREATE TABLE shared_calendar(date TEXT, type TEXT, note TEXT, url TEXT, school TEXT);
            CREATE TABLE tuition(school TEXT PRIMARY KEY, annual INTEGER, entrance INTEGER, basis TEXT,
              applies TEXT, note TEXT, url TEXT, checked TEXT);
        """)

        def insert(table, row):
            columns = [col[1] for col in db.execute(f"PRAGMA table_info({table})")]
            values = [row.get(c) for c in columns]
            db.execute(f"INSERT INTO {table} VALUES ({','.join('?' for c in columns)})",
                       [json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v for v in values])

        for r in routes:
            insert("routes", r)
            for s in r["sources"]:
                insert("sources", dict(s, route_id=r["id"]))
            for e in r.get("events", []):
                insert("events", dict(e, route_id=r["id"]))
        for item in syllabus:
            insert("syllabus", item)
        for event in calendar:
            insert("shared_calendar", event)
        for t in tuition:
            insert("tuition", t)
        assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    db.close()
    snapshot.replace(DATA / "admissions.sqlite")

    payload = json.dumps(dict(routes=routes, syllabus=syllabus, calendar=calendar, tuition=tuition),
                         ensure_ascii=False).replace("<", "\\u003c")
    src = ROOT / "src"
    script = (src / "guide.js").read_text(encoding="utf-8").replace("/*CHECKED_ZH*/", checked_zh)
    html = (
        (src / "index.html").read_text(encoding="utf-8")
        .replace("/*STYLE*/", (src / "guide.css").read_text(encoding="utf-8"))
        .replace("/*SCRIPT*/", script)
        .replace("/*CHECKED_DOT*/", checked_dot)
        .replace("<!--DATA-->", payload)
    )
    (ROOT / "dist").mkdir(exist_ok=True)
    (ROOT / "dist/index.html").write_text(html, encoding="utf-8")
    print(f"{len(routes)} routes, {len(syllabus)} syllabus items, {len(tuition)} tuition records, "
          f"{len(html.encode())} HTML bytes (latest checked: {latest_checked})")


if __name__ == "__main__":
    main()
