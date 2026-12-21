"""Run against a built and running local alpha: python tests/smoke_ui.py.
Requires Playwright and Chromium. Fixtures deliberately isolate public APIs.
"""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("ASTROHUB_TEST_URL", "http://127.0.0.1:8090")
now = datetime.now(timezone.utc).isoformat()
packet = {"fetched_at": now, "stale": False, "cached": False}
space = {"source": "NOAA SWPC fixture", "kp": {**packet, "value": {"kp": "6.3", "time_tag": now}}, "plasma": {**packet, "value": {"speed": "420", "density": "6", "time_tag": now}}, "mag": {**packet, "value": {"bz_gsm": "-5", "time_tag": now}}}
weather = {**packet, "source": "Open-Meteo fixture", "value": {"current": {"cloud_cover": 15, "temperature_2m": 3, "wind_speed_10m": 6, "relative_humidity_2m": 60, "time": now}, "hourly": {"time": [], "cloud_cover": []}}}

with sync_playwright() as p:
    options = {"headless": True}
    if os.environ.get("CHROMIUM_PATH"):
        options["executable_path"] = os.environ["CHROMIUM_PATH"]
    browser = p.chromium.launch(**options)
    context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 1000})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/data/**", lambda r: r.fulfill(json=space if "/space" in r.request.url else weather if "/weather" in r.request.url else {**packet, "value": None}))
    page.goto(BASE)
    expect(page.get_by_role("heading", name="Einstellungen")).to_be_visible()
    page.get_by_label("Standortname").fill("Schmitten Test")
    page.get_by_label("Breitengrad").fill("46.85")
    page.get_by_label("Längengrad").fill("7.25")
    page.get_by_role("button", name="Standort speichern").click()
    expect(page.get_by_role("heading", name="Übersicht")).to_be_visible()
    expect(page.get_by_text("Planetarer Kp")).to_be_visible()
    expect(page.get_by_text("6.3", exact=True)).to_be_visible()
    if os.environ.get("ASTROHUB_SCREENSHOT"):
        page.screenshot(path=os.environ["ASTROHUB_SCREENSHOT"])
    page.get_by_role("button", name="Himmel & Suche").click()
    page.get_by_label("Über Horizont").uncheck()
    page.get_by_label("Intelligente Suche").fill("Jupiter")
    expect(page.get_by_role("button", name="Jupiter Jupiter · Planet")).to_be_visible()
    page.get_by_role("button", name="Meteor-Zähler").click()
    page.get_by_label("Sitzungsname").fill("Testnacht")
    page.get_by_role("button", name="Sitzung starten").click()
    page.get_by_role("button", name="+ Meteor").click()
    page.get_by_role("button", name="+ Meteor").click()
    expect(page.locator(".counter-number")).to_have_text("2")
    page.get_by_role("button", name="Pause", exact=True).click()
    expect(page.get_by_role("button", name="+ Meteor")).to_be_disabled()
    page.get_by_role("button", name="Fortsetzen").click()
    page.get_by_role("button", name="Sitzung beenden").click()
    page.get_by_role("button", name="Korrigieren").first.click()
    expect(page.locator(".counter-number")).to_have_text("1")
    with page.expect_download() as dl:
        page.get_by_role("button", name="PDF", exact=True).click()
    assert Path(dl.value.path()).read_bytes().startswith(b"%PDF")
    with page.expect_download() as dl:
        page.get_by_role("button", name="CSV", exact=True).click()
    assert "event_utc" in Path(dl.value.path()).read_text()
    page.get_by_role("button", name="Alarm", exact=False).first.click()
    page.get_by_role("button", name="Alarm hinzufügen").click()
    expect(page.get_by_role("status")).to_contain_text("Kp-Schwelle erreicht")
    page.get_by_role("button", name="Roter Nachtmodus").click()
    expect(page.locator("html")).to_have_attribute("data-night", "true")
    # Service worker pre-caches the production application, including PDF chunks.
    page.evaluate("navigator.serviceWorker.ready")
    page.reload()
    expect(page.get_by_role("heading", name="Übersicht")).to_be_visible()
    context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading", name="Übersicht")).to_be_visible()
    page.get_by_role("button", name="Meteor-Zähler").click()
    expect(page.locator(".counter-number")).to_have_text("1")
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_role("button", name="Menü", exact=True).click()
    page.get_by_role("button", name="Übersicht").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    browser.close()
print("UI smoke: location, sky, meteor count/pause/correction, PDF/CSV, alert, night mode, offline reload and mobile layout OK")
