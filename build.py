"""Build the offline guide and queryable SQLite snapshot from reviewed JSON."""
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


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def key(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:16]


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


def validate(routes, syllabus, calendar):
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
    for route in routes:
        route["id"] = key(route["school"], route["unit"], route["route"], route["year"])
    for item in syllabus:
        item.setdefault("id", key(item["subject"], item["ja"], item["page"]))

    latest_checked = validate(routes, syllabus, calendar)
    y, m, d = latest_checked.split("-")
    checked_dot = f"{y}.{m}.{d}"
    checked_zh = f"{y} 年 {int(m)} 月 {int(d)} 日"

    if check_only:
        print(f"OK: {len(routes)} routes, {len(syllabus)} syllabus items, {len(calendar)} calendar events (latest checked: {latest_checked})")
        return

    snapshot = DATA / "admissions.sqlite.tmp"
    snapshot.unlink(missing_ok=True)
    with sqlite3.connect(snapshot) as db:
        db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE routes(id TEXT PRIMARY KEY, school TEXT, unit TEXT, route TEXT, year INTEGER,
              status TEXT, field TEXT, eligibility TEXT, eju TEXT, english TEXT, selection TEXT,
              quota TEXT, deadline TEXT, match TEXT);
            CREATE TABLE sources(route_id TEXT REFERENCES routes, title TEXT, url TEXT, section TEXT, checked TEXT);
            CREATE TABLE events(route_id TEXT REFERENCES routes, date TEXT, type TEXT, note TEXT);
            CREATE TABLE syllabus(id TEXT PRIMARY KEY, subject TEXT, ja TEXT, zh TEXT, page TEXT, version TEXT,
              change TEXT, url TEXT, sample TEXT, note TEXT, revisionSource TEXT, checked TEXT);
            CREATE TABLE shared_calendar(date TEXT, type TEXT, note TEXT, url TEXT, school TEXT);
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
        assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    db.close()
    snapshot.replace(DATA / "admissions.sqlite")

    payload = json.dumps(dict(routes=routes, syllabus=syllabus, calendar=calendar), ensure_ascii=False).replace("<", "\\u003c")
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
    print(f"{len(routes)} routes, {len(syllabus)} syllabus items, {len(html.encode())} HTML bytes (latest checked: {latest_checked})")


if __name__ == "__main__":
    main()

