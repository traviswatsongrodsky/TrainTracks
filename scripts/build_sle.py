"""Build sle.json for the page from CTDOT's Shore Line East GTFS schedule.

Keeps rail trips that stop at both Old Saybrook and New London (the stretch that
passes the house), with their times there and at New Haven, plus the service calendar.
"""
import csv, io, json, sys, zipfile, urllib.request, datetime

URL = sys.argv[1] if len(sys.argv) > 1 else "https://ctrides.com/slegtfs.zip"
OUT = "sle.json"

if URL.startswith("http"):
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (TrainTracks schedule builder)"})
    data = urllib.request.urlopen(req, timeout=60).read()
else:
    data = open(URL, "rb").read()
z = zipfile.ZipFile(io.BytesIO(data))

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

stops = {s["stop_id"]: key(s.get("stop_name", "")) for s in rd("stops.txt")}
rail = {r["route_id"] for r in rd("routes.txt") if r.get("route_type", "").strip() in ("2", "100", "106")}
trips = {t["trip_id"]: t for t in rd("trips.txt") if not rail or t["route_id"] in rail}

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
if not out_trips:
    sys.exit("No Shore Line East trips found between Old Saybrook and New London; not writing sle.json")

out_trips.sort(key=lambda t: (t["dir"], t["t"]["OSB"]))
json.dump({"generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "source": URL, "services": services, "trips": out_trips},
          open(OUT, "w"), separators=(",", ":"))
print(f"Wrote {OUT}: {len(out_trips)} trips, {len(services)} service patterns")
