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
AREA_REQUIRED = ("id", "name", "jukuDensity", "jukuNote", "rent", "safety", "safetyNote", "noise", "noiseNote", "commute", "summary")
LANG_SCHOOL_REQUIRED = ("id", "name", "jaName", "area", "station", "certified", "location", "nationality",
                        "tuition", "scholarships", "management", "teaching", "ejuSupport", "reputation", "ratings", "sources")
MGMT_LEVELS = ("寬鬆", "適中", "偏嚴", "嚴格")
RATING_KEYS = ("juku", "env", "intl", "cost9m", "flex", "eju")
NAT_KEYS = ("cn", "twHk", "kr", "sea", "west")
SCORE_PARTS = {"jp": 400, "jpw": 50, "math": 200, "phy": 100, "chem": 100}
CLOSED = ("停招", "不適用")

# Standardised research-direction tags, derived from the free-text `field`.
# Order matters only for display; a record can carry several tags.
TAG_RULES = (
    ("機械", ("機械",)),
    ("電氣電子", ("電氣", "電気", "電子")),
    ("情報", ("情報", "計算機", "電腦", "計算科學", "媒體", "數理", "數據", "データ", "生物資訊")),
    ("通信", ("通信",)),
    ("半導體", ("半導體", "半導体")),
    ("材料", ("材料",)),
    ("物理・應用物理", ("物理", "光學")),
    ("化學", ("化學", "化学")),
    ("控制・系統", ("控制", "系統", "智能", "システム", "AI", "機器人", "経営システム")),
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


def derive_apply_wave(route):
    if route.get("match") in CLOSED:
        return "停招／不適用", "此途徑已停招或不適用", 99
    dates = [date.fromisoformat(e["date"]) for e in route.get("events", [])
             if e["type"] in ("網路出願", "出願截止", "文件送件")]
    if not dates:
        return "時期待公布", "待核對正式出願日期", 50
    first = min(dates)
    month = first.month
    hint = f"{route['year']} 入學・{month} 月有出願或送件日程"
    if month in (1, 2) and "一般選抜" in route["route"] and "共通" in (route.get("eju") or ""):
        return "第4批：1月底–2月（共通テスト後）", hint, 40
    if 6 <= month <= 9:
        return "第1批：6–9月（夏秋早鳥）", hint, month
    if month in (10, 11):
        return "第2批：10–11月（秋季先發）", hint, month
    if month in (12, 1):
        return "第3批：12–1月（冬季主力）", hint, 12 if month == 12 else 13
    return "時期待公布", hint, 50


def validate_research(research, routes):
    """Check research.json; report every problem at once with a readable location."""
    errors = []
    keys = {(r["school"], r["route"]) for r in routes}
    seen = set()
    for group in ("stats", "guides"):
        for i, row in enumerate(research.get(group) or []):
            pair = row.get("school"), row.get("route")
            identity = (group, *pair, row.get("unit"), row.get("year"))
            ctx = f"research.{group}[{i}] ({pair[0]} / {pair[1]} / {row.get('unit') or '-'} / {row.get('year')})"
            if identity in seen:
                errors.append(f"{ctx}: duplicate record")
            seen.add(identity)
            if pair not in keys:
                errors.append(f"{ctx}: no matching school + route in admissions.json")
            if not isinstance(row.get("year"), int):
                errors.append(f"{ctx}: year must be an int")
            check_url(row.get("url"), ctx, errors)
            if not row.get("section"):
                errors.append(f"{ctx}: missing section")
            check_date(row.get("checked"), ctx, errors)
            if group == "stats":
                for col in ("applicants", "examinees", "admitted"):
                    n = row.get(col)
                    if n is not None and (type(n) is not int or n < 0):
                        errors.append(f"{ctx}: {col} must be a non-negative int or null")
            elif not row.get("screening") or not row.get("documents"):
                errors.append(f"{ctx}: missing screening or documents")
    if errors:
        raise SystemExit("Validation failed (research.json):\n  - " + "\n  - ".join(errors))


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


def check_latlng(item, ctx, errors):
    lat, lng = item.get("lat"), item.get("lng")
    if not isinstance(lat, (int, float)) or isinstance(lat, bool) or not (24 <= lat <= 46):
        errors.append(f"{ctx}: lat must be a number in 24..46 (got {lat!r})")
    if not isinstance(lng, (int, float)) or isinstance(lng, bool) or not (122 <= lng <= 146):
        errors.append(f"{ctx}: lng must be a number in 122..146 (got {lng!r})")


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


def validate(routes, syllabus, calendar, tuition, areas, lang_schools, map_data):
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

    seen_area_ids = set()
    seen_area_names = set()
    for i, a in enumerate(areas):
        ctx = f"schools.areas[{i}] ({a.get('name', '?')})"
        for field in AREA_REQUIRED:
            if a.get(field) in (None, ""):
                errors.append(f"{ctx}: missing required field {field!r}")
        for rfield in ("jukuDensity", "safety", "noise"):
            v = a.get(rfield)
            if not isinstance(v, int) or isinstance(v, bool) or not (1 <= v <= 5):
                errors.append(f"{ctx}: {rfield} must be an int in 1..5")
        if a.get("id") in seen_area_ids:
            errors.append(f"{ctx}: duplicate area id {a.get('id')!r}")
        seen_area_ids.add(a.get("id"))
        if a.get("name") in seen_area_names:
            errors.append(f"{ctx}: duplicate area name {a.get('name')!r}")
        seen_area_names.add(a.get("name"))

    seen_ls = set()
    for i, ls in enumerate(lang_schools):
        ctx = f"schools.schools[{i}] ({ls.get('name', '?')})"
        for field in LANG_SCHOOL_REQUIRED:
            if ls.get(field) in (None, "", []):
                errors.append(f"{ctx}: missing required field {field!r}")
        if ls.get("id") in seen_ls:
            errors.append(f"{ctx}: duplicate school id {ls.get('id')!r}")
        seen_ls.add(ls.get("id"))
        if ls.get("area") not in seen_area_names:
            errors.append(f"{ctx}: unknown area {ls.get('area')!r}")
        mgmt = ls.get("management") or {}
        if mgmt.get("level") not in MGMT_LEVELS:
            errors.append(f"{ctx}.management.level: must be one of {MGMT_LEVELS}")
        ratings = ls.get("ratings") or {}
        for rk in RATING_KEYS:
            rv = ratings.get(rk)
            if not isinstance(rv, int) or isinstance(rv, bool) or not (1 <= rv <= 5):
                errors.append(f"{ctx}.ratings.{rk}: must be an int in 1..5")
        nat = ls.get("nationality") or {}
        if any(not isinstance(nat.get(nk), int) or isinstance(nat.get(nk), bool) or nat.get(nk) < 0 for nk in NAT_KEYS):
            errors.append(f"{ctx}.nationality: {NAT_KEYS} must be non-negative ints")
        elif sum(nat[nk] for nk in NAT_KEYS) != 100:
            errors.append(f"{ctx}.nationality: sum of {NAT_KEYS} must equal 100")
        tui = ls.get("tuition") or {}
        for tk in ("firstYear", "nineMonthEst", "entrance"):
            tv = tui.get(tk)
            if not isinstance(tv, int) or isinstance(tv, bool) or tv <= 0:
                errors.append(f"{ctx}.tuition.{tk}: must be a positive int")
        if not isinstance(tui.get("semiAnnual"), bool):
            errors.append(f"{ctx}.tuition.semiAnnual: must be a bool")
        for j, s in enumerate(ls.get("sources") or []):
            sctx = f"{ctx}.sources[{j}]"
            if not s.get("title"):
                errors.append(f"{sctx}: missing title")
            check_url(s.get("url"), sctx, errors)
            check_date(s.get("checked"), sctx, errors)
            if isinstance(s.get("checked"), str) and DATE_RE.match(s["checked"]):
                checked_dates.append(s["checked"])

    mctx = "map"
    check_date(map_data.get("checked"), mctx, errors)
    if isinstance(map_data.get("checked"), str) and DATE_RE.match(map_data["checked"]):
        checked_dates.append(map_data["checked"])
    cfg = map_data.get("config") or {}
    if not isinstance(cfg.get("googleMapsApiKey"), str):
        errors.append("map.config.googleMapsApiKey: expected string (empty disables bundled key)")
    check_url(cfg.get("onlineUrl"), "map.config.onlineUrl", errors)

    seen_sc = set()
    for i, sc in enumerate(map_data.get("schoolCoords") or []):
        sctx = f"map.schoolCoords[{i}] ({sc.get('id', '?')})"
        sid = sc.get("id")
        if sid not in seen_ls:
            errors.append(f"{sctx}: unknown language school id {sid!r}")
        elif sid in seen_sc:
            errors.append(f"{sctx}: duplicate schoolCoord id {sid!r}")
        seen_sc.add(sid)
        if not sc.get("address"):
            errors.append(f"{sctx}: missing address")
        check_latlng(sc, sctx, errors)
    if seen_sc != seen_ls:
        errors.append(f"map.schoolCoords: missing coords for {sorted(seen_ls - seen_sc)}")

    seen_ac = set()
    for i, ac in enumerate(map_data.get("areaCoords") or []):
        actx = f"map.areaCoords[{i}] ({ac.get('id', '?')})"
        aid = ac.get("id")
        if aid not in seen_area_ids:
            errors.append(f"{actx}: unknown area id {aid!r}")
        elif aid in seen_ac:
            errors.append(f"{actx}: duplicate areaCoord id {aid!r}")
        seen_ac.add(aid)
        check_latlng(ac, actx, errors)
    if seen_ac != seen_area_ids:
        errors.append(f"map.areaCoords: missing coords for {sorted(seen_area_ids - seen_ac)}")

    seen_campuses = set()
    campus_schools = set()
    for i, cp in enumerate(map_data.get("campuses") or []):
        cctx = f"map.campuses[{i}] ({cp.get('school', '?')} / {cp.get('campus', '?')})"
        for field in ("id", "school", "campus", "units", "address", "region"):
            if not cp.get(field):
                errors.append(f"{cctx}: missing required field {field!r}")
        cid = cp.get("id")
        if cid in seen_campuses:
            errors.append(f"{cctx}: duplicate campus id {cid!r}")
        seen_campuses.add(cid)
        if cp.get("school") not in schools:
            errors.append(f"{cctx}: school not found in admissions.json")
        else:
            campus_schools.add(cp["school"])
        if cp.get("region") not in ("tokyo", "japan"):
            errors.append(f"{cctx}: region must be 'tokyo' or 'japan'")
        check_latlng(cp, cctx, errors)
    if campus_schools != schools:
        errors.append(f"map.campuses: missing STEM campus for {sorted(schools - campus_schools)}")

    for kind in ("juku", "stations", "shopping"):
        seen_kind = set()
        for i, item in enumerate(map_data.get(kind) or []):
            kctx = f"map.{kind}[{i}] ({item.get('name', '?')})"
            kid = item.get("id")
            if not kid or not item.get("name"):
                errors.append(f"{kctx}: missing id or name")
            if kid in seen_kind:
                errors.append(f"{kctx}: duplicate id {kid!r}")
            seen_kind.add(kid)
            check_latlng(item, kctx, errors)

    for service in map_data["transit"]:
        check_url(service["url"], "transit", errors)
        check_date(service["checked"], "transit", errors)
    if set(map_data["access"]) != {p["id"] for p in map_data["campuses"]}:
        errors.append("campus access keys do not match campus ids")
    for kind in ("access", "exam", "dorm", "costs"):
        seen = set()
        entries = map_data[kind]
        for row in (entries.values() if kind == "access" else entries):
            check_url(row["url"], kind, errors)
            check_date(row["checked"], kind, errors)
            checked_dates.append(row["checked"])
            key = row.get("id") or row.get("region")
            if kind != "access" and (not key or key in seen):
                errors.append(f"duplicate or missing {kind} key {key}")
            seen.add(key)
            if kind == "costs" and not 0 < row["rent"] <= row["monthly"]:
                errors.append(f"invalid budget {key}")
            if kind in ("exam", "dorm"):
                if not row["name"] or not row["address"]:
                    errors.append(f"missing address {key}")
                if (row.get("lat"), row.get("lng")) != (None, None):
                    if not (20 <= (row.get("lat") or 0) <= 46 and 122 <= (row.get("lng") or 0) <= 154):
                        errors.append(f"invalid coordinates {key}")
            if kind == "dorm" and (row["school"] not in schools or row["fee"] < 0):
                errors.append(f"invalid dorm {key}")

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
    schools_data = read("schools.json")
    areas = schools_data["areas"]
    lang_schools = schools_data["schools"]
    map_data = read("map.json")
    atlas = read("atlas.json")
    map_data.update(atlas)
    for campus in map_data["campuses"]:
        access = atlas["access"][campus["id"]]
        campus.update(station=access["access"], url=access["url"], accessChecked=access["checked"])

    research = read("research.json")
    validate_research(research, routes)
    for event in calendar:
        event.setdefault("certainty", "official")
    for route in routes:
        route["certainty"] = ("history" if route["year"] < 2028 else
                              "notice" if "預告" in route["status"] else
                              "official" if "已定" in route["status"] else "pending")
        route["excludeProjection"] = any(
            newer["year"] == 2028 and newer["school"] == route["school"]
            and newer["route"] == route["route"] and route["unit"].startswith(newer["unit"])
            and (newer["match"] in CLOSED or newer.get("events"))
            for newer in routes)
        route["id"] = key(route["school"], route["unit"], route["route"], route["year"])
        route["tags"] = derive_tags(route.get("field"))
        route["ejuSessions"] = derive_sessions(route.get("eju"))
        wave, hint, order = derive_apply_wave(route)
        route["applyWave"] = wave
        route["applyHint"] = hint
        route["applyOrder"] = order
    for item in syllabus:
        item.setdefault("id", key(item["subject"], item["ja"], item["page"]))

    latest_checked = validate(routes, syllabus, calendar, tuition, areas, lang_schools, map_data)
    latest_checked = max([latest_checked] + [r["checked"] for rows in research.values() for r in rows])
    y, m, d = latest_checked.split("-")
    checked_dot = f"{y}.{m}.{d}"
    checked_zh = f"{y} 年 {int(m)} 月 {int(d)} 日"

    if check_only:
        print(f"OK: {len(routes)} routes, {len(syllabus)} syllabus items, {len(calendar)} calendar events, "
              f"{len(tuition)} tuition records, {len(lang_schools)} language schools, "
              f"{len(map_data['campuses'])} STEM campuses (latest checked: {latest_checked})")
        return

    snapshot = DATA / "admissions.sqlite.tmp"
    snapshot.unlink(missing_ok=True)
    with sqlite3.connect(snapshot) as db:
        db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE routes(id TEXT PRIMARY KEY, school TEXT, unit TEXT, route TEXT, year INTEGER,
              status TEXT, field TEXT, tags TEXT, eligibility TEXT, eju TEXT, ejuSessions TEXT, thresholds TEXT,
              english TEXT, selection TEXT, quota TEXT, deadline TEXT, match TEXT,
              applyWave TEXT, applyHint TEXT, applyOrder INTEGER, certainty TEXT, excludeProjection INTEGER);
            CREATE TABLE admission_stats(school TEXT, route TEXT, unit TEXT, year INTEGER,
              applicants INTEGER, examinees INTEGER, admitted INTEGER, url TEXT, section TEXT, checked TEXT,
              PRIMARY KEY(school, route, unit, year));
            CREATE TABLE application_guides(school TEXT, route TEXT, year INTEGER, documents TEXT,
              screening TEXT, url TEXT, section TEXT, checked TEXT, PRIMARY KEY(school, route, year));
            CREATE TABLE sources(route_id TEXT REFERENCES routes, title TEXT, url TEXT, section TEXT, checked TEXT);
            CREATE TABLE events(route_id TEXT REFERENCES routes, date TEXT, type TEXT, note TEXT);
            CREATE TABLE syllabus(id TEXT PRIMARY KEY, subject TEXT, ja TEXT, zh TEXT, page TEXT, version TEXT,
              change TEXT, url TEXT, sample TEXT, note TEXT, revisionSource TEXT, checked TEXT);
            CREATE TABLE shared_calendar(date TEXT, type TEXT, note TEXT, url TEXT, school TEXT, certainty TEXT);
            CREATE TABLE tuition(school TEXT PRIMARY KEY, annual INTEGER, entrance INTEGER, basis TEXT,
              applies TEXT, note TEXT, url TEXT, checked TEXT);
            CREATE TABLE tokyo_areas(id TEXT PRIMARY KEY, name TEXT, jukuDensity INTEGER, jukuNote TEXT,
              rent TEXT, safety INTEGER, safetyNote TEXT, noise INTEGER, noiseNote TEXT, commute TEXT, summary TEXT);
            CREATE TABLE language_schools(id TEXT PRIMARY KEY, name TEXT, jaName TEXT, area TEXT, station TEXT,
              certified TEXT, location TEXT, nationality TEXT, tuition TEXT, scholarships TEXT, management TEXT,
              teaching TEXT, ejuSupport TEXT, reputation TEXT, ratings TEXT, sources TEXT);
            CREATE TABLE transit_sources(name TEXT PRIMARY KEY, url TEXT, checked TEXT);
            CREATE TABLE campus_access(campus_id TEXT PRIMARY KEY, access TEXT, url TEXT, checked TEXT);
            CREATE TABLE exam_venues(id TEXT PRIMARY KEY, name TEXT, address TEXT, year INTEGER,
              session TEXT, lat REAL, lng REAL, note TEXT, url TEXT, checked TEXT);
            CREATE TABLE dormitories(id TEXT PRIMARY KEY, name TEXT, school TEXT, address TEXT,
              fee INTEGER, note TEXT, url TEXT, checked TEXT);
            CREATE TABLE living_costs(region TEXT PRIMARY KEY, monthly INTEGER, rent INTEGER,
              year INTEGER, note TEXT, url TEXT, checked TEXT);
            CREATE TABLE map_points(id TEXT PRIMARY KEY, kind TEXT, name TEXT, area TEXT, address TEXT,
              lat REAL, lng REAL, meta TEXT);
        """)

        def insert(table, row):
            columns = [col[1] for col in db.execute(f"PRAGMA table_info({table})")]
            values = [row.get(c) for c in columns]
            db.execute(f"INSERT INTO {table} VALUES ({','.join('?' for c in columns)})",
                       [json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v for v in values])

        for row in research["stats"]:
            insert("admission_stats", row)
        for row in research["guides"]:
            insert("application_guides", row)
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
        for a in areas:
            insert("tokyo_areas", a)
        for ls in lang_schools:
            insert("language_schools", ls)
        ls_by_id = {ls["id"]: ls for ls in lang_schools}
        area_by_id = {a["id"]: a for a in areas}
        for service in atlas["transit"]:
            insert("transit_sources", service)
        for campus_key, item in atlas["access"].items():
            insert("campus_access", dict(campus_id=campus_key, **item))
        for kind, table in (("exam", "exam_venues"), ("dorm", "dormitories"), ("costs", "living_costs")):
            for row in atlas[kind]:
                insert(table, row)
                if kind != "costs":
                    insert("map_points", dict(id=kind + ":" + row["id"], kind=kind, name=row["name"],
                                             address=row["address"], lat=row.get("lat"), lng=row.get("lng"), meta=row))
        for sc in map_data["schoolCoords"]:
            ls = ls_by_id[sc["id"]]
            insert("map_points", dict(id=f"lang:{sc['id']}", kind="lang", name=ls["name"], area=ls["area"],
                                      address=sc["address"], lat=sc["lat"], lng=sc["lng"], meta=sc))
        for ac in map_data["areaCoords"]:
            ar = area_by_id[ac["id"]]
            insert("map_points", dict(id=f"area:{ac['id']}", kind="area", name=ar["name"], area=ar["name"],
                                      address="", lat=ac["lat"], lng=ac["lng"], meta=ar))
        for cp in map_data["campuses"]:
            insert("map_points", dict(id=f"uni:{cp['id']}", kind="uni", name=f"{cp['school']} {cp['campus']}",
                                      area=cp["region"], address=cp["address"], lat=cp["lat"], lng=cp["lng"], meta=cp))
        for jk in map_data["juku"]:
            insert("map_points", dict(id=f"juku:{jk['id']}", kind="juku", name=jk["name"], area=jk.get("area", ""),
                                      address=jk.get("address", ""), lat=jk["lat"], lng=jk["lng"], meta=jk))
        for st in map_data["stations"]:
            insert("map_points", dict(id=f"station:{st['id']}", kind="station", name=st["name"], area="",
                                      address=st.get("lines", ""), lat=st["lat"], lng=st["lng"], meta=st))
        for sp in map_data["shopping"]:
            insert("map_points", dict(id=f"shopping:{sp['id']}", kind="shopping", name=sp["name"], area=sp.get("area", ""),
                                      address="", lat=sp["lat"], lng=sp["lng"], meta=sp))
        assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    db.close()
    snapshot.replace(DATA / "admissions.sqlite")

    payload = json.dumps(dict(research=research, routes=routes, syllabus=syllabus, calendar=calendar, tuition=tuition,
                              areas=areas, langSchools=lang_schools, mapData=map_data),
                         ensure_ascii=False).replace("<", "\\u003c")
    src = ROOT / "src"
    script = (src / "guide.js").read_text(encoding="utf-8").replace("/*CHECKED_ZH*/", checked_zh)
    for name in ("calendar", "research", "atlas"):
        script = script.replace(f"/*{name}*/", (src / f"{name}.js").read_text(encoding="utf-8"))
    html = (
        (src / "index.html").read_text(encoding="utf-8")
        .replace("/*STYLE*/", (src / "guide.css").read_text(encoding="utf-8") + (src / "atlas.css").read_text(encoding="utf-8"))
        .replace("/*SCRIPT*/", script)
        .replace("/*CHECKED_DOT*/", checked_dot)
        .replace("<!--DATA-->", payload)
    )
    (ROOT / "dist").mkdir(exist_ok=True)
    (ROOT / "dist/index.html").write_text(html, encoding="utf-8")
    print(f"{len(routes)} routes, {len(syllabus)} syllabus items, {len(tuition)} tuition records, "
          f"{len(lang_schools)} language schools, {len(map_data['campuses'])} STEM campuses, {len(html.encode())} HTML bytes (latest checked: {latest_checked})")


if __name__ == "__main__":
    main()
