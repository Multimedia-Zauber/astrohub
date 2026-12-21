"""Read-only public provider gateway. No API keys or arbitrary URLs."""
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from hashlib import sha256
import json

from fastapi import APIRouter, Query, HTTPException

router = APIRouter(prefix="/data")
CACHE = Path(__file__).resolve().parents[2] / "runtime" / "provider-cache"
LOCK = Lock()
NOAA = "https://services.swpc.noaa.gov/products/"
RTSW = "https://services.swpc.noaa.gov/json/rtsw/"
WEATHER = "https://api.open-meteo.com/v1/forecast"
GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
RELEASE = "https://api.github.com/repos/Multimedia-Zauber/astrohub/releases/latest"


def now():
    return datetime.now(timezone.utc).isoformat()


def retrieve(url, ttl=300):
    path = CACHE / (sha256(url.encode()).hexdigest() + ".json")
    cached = None
    try:
        cached = json.loads(path.read_text(encoding="utf-8"))
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(cached["fetched_at"])).total_seconds()
        if 0 <= age < ttl:
            return {**cached, "cached": True, "stale": False}
    except (OSError, ValueError, KeyError, TypeError):
        cached = None
    try:
        request = Request(url, headers={"User-Agent": "AstroHub/0.1 (public-data client)", "Accept": "application/json"})
        with urlopen(request, timeout=7) as response:
            raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError("Provider response too large")
        payload = {"value": json.loads(raw), "fetched_at": now()}
    except (OSError, ValueError):
        if cached:
            return {**cached, "cached": True, "stale": True}
        return {"value": None, "fetched_at": None, "cached": False, "stale": True}
    try:
        with LOCK:
            CACHE.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload), encoding="utf-8")
            tmp.replace(path)
    except OSError:
        pass
    return {**payload, "cached": False, "stale": False}


def latest(table, fields=(), aliases=None):
    """Normalize NOAA legacy tables and current JSON object products.

    Current RTSW products include multiple spacecraft. Only the designated
    active source is used; sample timestamps, not array order, determine recency.
    """
    if not isinstance(table, list) or not table:
        return None
    aliases = aliases or {}
    if isinstance(table[0], list):
        header = [str(k).lower() for k in table[0]]
        records = [dict(zip(header, row)) for row in table[1:] if isinstance(row, list) and len(row) == len(header)]
    else:
        records = [{str(k).lower(): v for k, v in row.items()} for row in table if isinstance(row, dict)]
    candidates = []
    for row in records:
        for source, dest in aliases.items():
            if source in row:
                row[dest] = row[source]
        if "active" in row and row["active"] is not True:
            continue
        if row.get("overall_quality") not in (None, 0, "0"):
            continue
        if not any(row.get(k) not in (None, "") for k in (fields or tuple(k for k in row if k != "time_tag"))):
            continue
        try:
            moment = datetime.fromisoformat(str(row["time_tag"]).replace("Z", "+00:00"))
            if moment.tzinfo is None:
                moment = moment.replace(tzinfo=timezone.utc)
        except (KeyError, ValueError):
            continue
        candidates.append((moment, row))
    return max(candidates, key=lambda item: item[0])[1] if candidates else None


def sample(url, fields, aliases=None):
    answer = retrieve(url)
    value = latest(answer["value"], fields, aliases)
    return {**answer, "value": value, "stale": answer["stale"] or value is None}


@router.get("/space")
def space():
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=3) as executor:
        kp = executor.submit(sample, NOAA + "noaa-planetary-k-index.json", ("kp",))
        plasma = executor.submit(sample, RTSW + "rtsw_wind_1m.json", ("speed", "density"), {"proton_speed": "speed", "proton_density": "density", "proton_temperature": "temperature"})
        mag = executor.submit(sample, RTSW + "rtsw_mag_1m.json", ("bz_gsm", "bt"))
        return {"source": "NOAA SWPC", "kp": kp.result(), "plasma": plasma.result(), "mag": mag.result()}


@router.get("/weather")
def weather(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    params = {"latitude": lat, "longitude": lon, "current": "cloud_cover,relative_humidity_2m,temperature_2m,dew_point_2m,wind_speed_10m,precipitation", "hourly": "cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high", "timezone": "UTC", "forecast_days": 2}
    return {"source": "Open-Meteo", **retrieve(WEATHER + "?" + urlencode(params), 900)}


@router.get("/places")
def places(q: str = Query(min_length=2, max_length=80)):
    response = retrieve(GEOCODE + "?" + urlencode({"name": q, "count": 8, "language": "de", "format": "json"}), 86400)
    if response["value"] is None:
        raise HTTPException(503, "Ortssuche nicht verfügbar")
    return {"source": "Open-Meteo GeoNames", "results": response["value"].get("results", []) if isinstance(response["value"], dict) else []}


@router.get("/updates")
def updates():
    return {"source": "GitHub Releases", **retrieve(RELEASE, 3600)}
