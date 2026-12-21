import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "science"))
from app import providers


class ProviderTests(unittest.TestCase):
    def test_latest_skips_missing(self):
        self.assertEqual(providers.latest([["time_tag", "Kp"], ["2026-01-01", "4.3"], ["2026-01-02", None]]), {"time_tag": "2026-01-01", "kp": "4.3"})
        self.assertIsNone(providers.latest(None))

    def test_unavailable_not_synthetic(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(providers, "CACHE", Path(temp)), patch.object(providers, "urlopen", side_effect=OSError("offline")):
            result = providers.retrieve(providers.WEATHER)
            self.assertIsNone(result["value"])
            self.assertTrue(result["stale"])

    def test_stale_cache_retains_timestamp(self):
        import json
        from hashlib import sha256
        with tempfile.TemporaryDirectory() as temp, patch.object(providers, "CACHE", Path(temp)), patch.object(providers, "urlopen", side_effect=OSError("offline")):
            url = providers.WEATHER
            cached = {"value": {"current": {"cloud_cover": 12}}, "fetched_at": "2020-01-01T00:00:00+00:00"}
            (Path(temp) / (sha256(url.encode()).hexdigest() + ".json")).write_text(json.dumps(cached))
            result = providers.retrieve(url)
            self.assertEqual(result["value"], cached["value"])
            self.assertEqual(result["fetched_at"], cached["fetched_at"])
            self.assertTrue(result["stale"])

    def test_location_validation(self):
        from fastapi.testclient import TestClient
        from app.main import app
        response = TestClient(app).get("/data/weather?lat=91&lon=7")
        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main()
