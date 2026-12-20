"""Build sle.json for the page from CTDOT's Shore Line East GTFS schedule.

Keeps rail trips that stop at both Old Saybrook and New London (the stretch that
passes the house), with their times there and at New Haven, plus the service calendar.
"""
import csv, io, json, sys, zipfile, urllib.request, datetime

URLS = [sys.argv[1]] if len(sys.argv) > 1 else [
    # CTDOT's developer page points to Amtrak's national GTFS for Shore Line East (Amtrak operates it)
    "https://content.amtrak.com/content/gtfs/GTFS.zip",
    "https://ctrides.com/slegtfs.zip",
    "http://ctrides.com/slegtfs.zip",
    "https://www.shorelineeast.com/google_transit.zip",
    "http://www.shorelineeast.com/google_transit.zip",
]
OUT = "sle.json"
LOG = open("sle_build_log.txt", "w")
def log(*a):
    print(*a); print(*a, file=LOG); LOG.flush()

z = None
for URL in URLS:
    try:
        if URL.startswith("http"):
            req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"})
            resp = urllib.request.urlopen(req, timeout=60)
            data = resp.read()
            log(URL, "->", resp.status, resp.headers.get("Content-Type"), len(data), "bytes")
        else:
            data = open(URL, "rb").read()
        z = zipfile.ZipFile(io.BytesIO(data))
        log("zip files:", z.namelist())
        break
    except Exception as e:
        log(URL, "failed:", repr(e)[:300])
if z is None:
    sys.exit(1)

def rd(name):
    for n in z.namelist():
        if n.split("/")[-1] == name:
            return list(csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig")))
    return []

def key(name):
    n = name.lower()
    if "new london" in n: return "NLC"
    if "saybrook" in n: return "OSB"
    if "new haven" in n and "state" not in n: return "NHV"
    return None

def skey(s):
    sid = s["stop_id"]
    if sid in ("NLC", "OSB", "NHV"): return sid
    if len(sid) == 3 and sid.isalpha(): return None  # other Amtrak station codes (e.g. STS = State Street)
    return key(s.get("stop_name", ""))
stops = {s["stop_id"]: skey(s) for s in rd("stops.txt")}
log("keyed stops:", {k: v for k, v in stops.items() if v})
agencies = rd("agency.txt")
log("agencies:", [(a.get("agency_id"), a.get("agency_name")) for a in agencies])
sle_ag = {a.get("agency_id", "") for a in agencies if any(w in (a.get("agency_name", "") + a.get("agency_url", "")).lower() for w in ("shore line", "shoreline", "ctrail"))}
routes = rd("routes.txt")
def is_sle(r):
    name = (r.get("route_long_name", "") + " " + r.get("route_short_name", "")).lower()
    if "shore line east" in name or "shoreline east" in name: return True
    if len(agencies) <= 1: return True  # an SLE-only feed
    return bool(sle_ag) and r.get("agency_id", "") in sle_ag
rail = {r["route_id"] for r in routes if is_sle(r) and r.get("route_type", "2").strip() in ("2", "100", "106", "")}
log("SLE rail routes:", [(r["route_id"], r.get("route_long_name")) for r in routes if r["route_id"] in rail])
if not rail:
    sys.exit("No Shore Line East routes in this feed")
trips = {t["trip_id"]: t for t in rd("trips.txt") if t["route_id"] in rail}

times = {}
for st in rd("stop_times.txt"):
    tid = st["trip_id"]
    if tid not in trips: continue
    k = stops.get(st["stop_id"])
    if not k: continue
    t = (st.get("departure_time") or st.get("arrival_time") or "").strip()
    if not t: continue
    times.setdefault(tid, {})[k] = (int(st["stop_sequence"]), t if len(t) == 8 else t.zfill(8))

out_trips = []
for tid, ks in times.items():
    if "OSB" not in ks or "NLC" not in ks: continue
    t = trips[tid]
    out_trips.append({
        "n": (t.get("trip_short_name") or tid).strip(),
        "sv": t["service_id"],
        "dir": 1 if ks["NLC"][0] > ks["OSB"][0] else -1,
        "t": {k: v[1] for k, v in ks.items()},
    })

services = {}
for c in rd("calendar.txt"):
    services[c["service_id"]] = {
        "d": [int(c[d]) for d in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")],
        "s": c["start_date"], "e": c["end_date"], "add": [], "rm": []}
for c in rd("calendar_dates.txt"):
    s = services.setdefault(c["service_id"], {"d": None, "s": "", "e": "", "add": [], "rm": []})
    (s["add"] if c["exception_type"].strip() == "1" else s["rm"]).append(c["date"])

used = {t["sv"] for t in out_trips}
services = {k: v for k, v in services.items() if k in used}
log("trips kept:", len(out_trips), "of", len(trips), "trips with keyed stops:", len(times))
if not out_trips:
    sys.exit("No Shore Line East trips found between Old Saybrook and New London; not writing sle.json")

out_trips.sort(key=lambda t: (t["dir"], t["t"]["OSB"]))
json.dump({"generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "source": URL, "services": services, "trips": out_trips},
          open(OUT, "w"), separators=(",", ":"))
log(f"Wrote {OUT}: {len(out_trips)} trips, {len(services)} service patterns")

# ---------- NEC track shape for the map (from a Northeast Regional trip's shape)
try:
    import math
    def hav(a, b):
        R = 6371.0
        la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
        h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
        return 2 * R * math.asin(math.sqrt(h))
    ner = {r["route_id"] for r in routes if any(w in (r.get("route_long_name", "") or "").lower() for w in ("northeast regional", "acela"))}
    cand = {t["shape_id"] for t in rd("trips.txt") if t["route_id"] in ner and t.get("shape_id")}
    log("NE Regional shapes:", len(cand))
    pts = {}
    name = next(n for n in z.namelist() if n.split("/")[-1] == "shapes.txt")
    for row in csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig")):
        if row["shape_id"] in cand:
            lat, lon = float(row["shape_pt_lat"]), float(row["shape_pt_lon"])
            if 40.70 <= lat <= 42.40 and -74.05 <= lon <= -71.00:
                pts.setdefault(row["shape_id"], []).append((int(row["shape_pt_sequence"]), lat, lon))
    NLC, KIN, NYP = (41.3543, -72.0932), (41.4844, -71.5258), (40.7506, -73.9935)
    best = None
    for sid, p in pts.items():
        p.sort()
        ll = [(a, b) for _, a, b in p]
        log("shape", sid, len(ll), "pts; km to NLC %.2f, KIN %.2f" % (min(hav(NLC, q) for q in ll), min(hav(KIN, q) for q in ll)))
        if min(hav(NLC, q) for q in ll) > 2.0 or min(hav(KIN, q) for q in ll) > 2.0: continue
        if best is None or len(ll) > len(best): best = ll
    if best:
        if hav(best[-1], NYP) < hav(best[0], NYP): best.reverse()   # run New York -> Boston
        keep = [best[0]]
        for q in best[1:]:
            if hav(keep[-1], q) >= 0.03: keep.append(q)
        json.dump({"pts": [[round(a, 5), round(b, 5)] for a, b in keep]}, open("nec_shape.json", "w"), separators=(",", ":"))
        log(f"Wrote nec_shape.json: {len(keep)} points")
    else:
        log("No NEC shape found")
except Exception as e:
    log("shape step failed:", repr(e)[:300])

# ---------- daily train counts past the house (between Old Saybrook and New London)
try:
    W = {"NYP","NRO","STM","BRP","NHV","STS","OSB","WAS","BAL","PHL","TRE","NWK","MET","WIL","BWI","NCR","ABE","NHV","NLC","MYS","WLY","KIN","PVD","RTE","BBY","BOS"}
    west = {"WAS","BAL","BWI","NCR","WIL","PHL","TRE","MET","NWK","EWR","NYP","NRO","STM","BRP","NHV","STS","OSB"}
    east = {"NLC","MYS","WLY","KIN","PVD","RTE","BBY","BOS"}
    rmap = {r["route_id"]: r for r in routes}
    alltrips = {t["trip_id"]: t for t in rd("trips.txt")}
    seen = {}
    for st in rd("stop_times.txt"):
        sid = st["stop_id"]
        if sid in west or sid in east:
            seen.setdefault(st["trip_id"], set()).add("w" if sid in west else "e")
    through = [tid for tid, s in seen.items() if s == {"w", "e"}]
    cal = {c["service_id"]: c for c in rd("calendar.txt")}
    def runs(sv, d):
        c = cal.get(sv)
        if not c: return False
        y = d.strftime("%Y%m%d")
        day = ("monday","tuesday","wednesday","thursday","friday","saturday","sunday")[d.weekday()]
        return c[day] == "1" and c["start_date"] <= y <= c["end_date"]
    for d in [datetime.date(2026, 12, 19), datetime.date(2026, 12, 20), datetime.date(2027, 1, 13), datetime.date(2027, 1, 16), datetime.date(2027, 1, 17)]:
        cnt = {}
        for tid in through:
            t = alltrips[tid]
            if not runs(t["service_id"], d): continue
            r = rmap.get(t["route_id"], {})
            name = r.get("route_long_name") or r.get("route_short_name") or "?"
            if r.get("route_type", "2") not in ("2", "100", "106", ""): continue
            cnt[name] = cnt.get(name, 0) + 1
        log("COUNT", d.isoformat(), d.strftime("%a"), sum(cnt.values()), cnt)
except Exception as e:
    log("count step failed:", repr(e)[:300])
