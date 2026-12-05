"""Kiểm thử tích hợp tự động cho cả 3 dịch vụ (Academic 5001, Finance 5002, Portal 5000)."""

import importlib.util
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent


def load_module(module_name: str, file_path: Path):
    spec = importlib.util.spec_from_file_location(module_name, str(file_path))
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


academic_mod = load_module("academic_app", ROOT_DIR / "academic-service" / "app.py")
finance_mod = load_module("finance_app", ROOT_DIR / "finance-service" / "app.py")
portal_mod = load_module("portal_server", ROOT_DIR / "student-portal" / "server.py")


class TestIntegrationSuite(unittest.TestCase):
    def setUp(self):
        self.academic_client = TestClient(academic_mod.app)
        self.finance_client = TestClient(finance_mod.app)
        self.portal_client = TestClient(portal_mod.app)
        finance_mod.chaos_state["enabled"] = False

    def test_academic_endpoints(self):
        # 200 list
        r_list = self.academic_client.get("/api/v1/students")
        self.assertEqual(r_list.status_code, 200)
        self.assertGreaterEqual(len(r_list.json()["data"]), 15)

        # 200 single
        r_ok = self.academic_client.get("/api/v1/students/SV001")
        self.assertEqual(r_ok.status_code, 200)
        self.assertEqual(r_ok.json()["data"]["full_name"], "Nguyễn Văn An")

        # 400 invalid format
        r_400 = self.academic_client.get("/api/v1/students/ABCXYZ")
        self.assertEqual(r_400.status_code, 400)
        self.assertEqual(r_400.json()["error"]["code"], "INVALID_STUDENT_ID_FORMAT")

        # 404 not found
        r_404 = self.academic_client.get("/api/v1/students/SV999")
        self.assertEqual(r_404.status_code, 404)
        self.assertEqual(r_404.json()["error"]["code"], "STUDENT_NOT_FOUND")

    def test_finance_endpoints_and_chaos(self):
        # 200 single
        r_ok = self.finance_client.get("/api/v1/tuitions/SV001")
        self.assertEqual(r_ok.status_code, 200)
        self.assertEqual(r_ok.json()["data"]["status"], "ĐÃ HOÀN THÀNH")

        # 400 invalid format
        r_400 = self.finance_client.get("/api/v1/tuitions/ABCXYZ")
        self.assertEqual(r_400.status_code, 400)

        # 404 not found
        r_404 = self.finance_client.get("/api/v1/tuitions/SV999")
        self.assertEqual(r_404.status_code, 404)

        # 400 negative payment
        r_pay_bad = self.finance_client.post("/api/v1/tuitions/SV002/pay", json={"amount": -100})
        self.assertEqual(r_pay_bad.status_code, 400)

        # Chaos toggle -> 503
        r_chaos = self.finance_client.post("/api/v1/chaos/toggle", json={"enabled": True})
        self.assertEqual(r_chaos.status_code, 200)
        self.assertTrue(r_chaos.json()["data"]["chaos_enabled"])

        r_503 = self.finance_client.get("/api/v1/tuitions/SV001")
        self.assertEqual(r_503.status_code, 503)
        self.assertEqual(r_503.json()["error"]["code"], "FINANCE_SERVICE_UNAVAILABLE")

        # Restore
        self.finance_client.post("/api/v1/chaos/toggle", json={"enabled": False})

    def test_portal_aggregation_and_graceful_degradation(self):
        async def mock_get(self_client, url, timeout=2.5):
            if ":5001" in url:
                path = url.split(":5001")[1]
                r = self.academic_client.get(path)
                return httpx.Response(status_code=r.status_code, json=r.json())
            if ":5002" in url:
                raise httpx.ConnectError("Simulated Finance Service Shutdown")
            return httpx.Response(status_code=404, json={})

        with patch.object(httpx.AsyncClient, "get", new=mock_get):
            resp = self.portal_client.get("/api/portal/dashboard/SV001")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["academic"]["status_code"], 200)
        self.assertEqual(body["academic"]["data"]["student_id"], "SV001")
        self.assertEqual(body["finance"]["status_code"], 503)
        self.assertFalse(body["finance"]["available"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
