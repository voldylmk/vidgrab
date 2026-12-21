from dataclasses import replace
from urllib.error import HTTPError

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app import reports

ORIGIN = "https://vidgrab.example"
VALID = {"category": "download", "message": "Le téléchargement s'arrête avant la fin.", "contact": "test@example.org"}


def client():
    return TestClient(create_app(replace(Settings.from_env(), allowed_origins=(ORIGIN,), serve_front=True)))


def test_success_and_cors(monkeypatch):
    sent = []
    monkeypatch.setattr(reports, "send_report", lambda *args: sent.append(args))
    c = client()
    assert c.get("/signalement.html").status_code == 200
    headers = {"Origin": ORIGIN}
    preflight = c.options("/report", headers={**headers, "Access-Control-Request-Method": "POST",
                                              "Access-Control-Request-Headers": "content-type"})
    assert preflight.status_code == 200
    response = c.post("/report", json=VALID, headers=headers)
    assert response.status_code == 202
    assert response.json() == {"ok": True}
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert response.headers["cache-control"] == "no-store"
    assert sent == [tuple(VALID.values())]


def test_invalid_and_untrusted_requests_never_send(monkeypatch):
    monkeypatch.setattr(reports, "send_report", lambda *_: (_ for _ in ()).throw(AssertionError("unexpected send")))
    assert client().post("/report", json=VALID, headers={"Origin": "https://other.example"}).status_code == 403
    assert client().post("/report", json={**VALID, "category": "unknown"}).status_code == 422
    assert client().post("/report", json={**VALID, "message": " " * 20}).status_code == 422
    assert client().post("/report", json={**VALID, "message": "x" * 9000}).status_code == 413
    assert client().post("/report", data=VALID).status_code == 415


def test_unconfigured_service(monkeypatch):
    monkeypatch.delenv("REPORT_WEB3FORMS_KEY", raising=False)
    assert client().post("/report", json=VALID).status_code == 503


def test_provider_refusal_and_throttling(monkeypatch):
    monkeypatch.setenv("REPORT_WEB3FORMS_KEY", "test-only")
    def fail(req, timeout):
        raise HTTPError(req.full_url, 400, "Rejected", {}, None)
    monkeypatch.setattr(reports, "urlopen", fail)
    c = client()
    assert [c.post("/report", json=VALID).status_code for _ in range(4)] == [502, 502, 502, 429]


def test_report_email_template(monkeypatch):
    import json
    import re
    from datetime import datetime

    class FixedTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 12, 21, 10, 30, tzinfo=tz)

    class Accepted:
        status = 200
        def read(self, _):
            return b'{"success": true}'
        def __enter__(self):
            return self
        def __exit__(self, *_):
            pass

    outgoing = []
    def accept(req, timeout):
        outgoing.append(json.loads(req.data))
        return Accepted()

    monkeypatch.setattr(reports, "datetime", FixedTime)
    monkeypatch.setattr(reports, "urlopen", accept)
    monkeypatch.setenv("REPORT_WEB3FORMS_KEY", "test-only")
    reports.send_report("download", VALID["message"], "")
    reports.send_report("download", VALID["message"], VALID["contact"])
    first, second = outgoing
    assert first["access_key"] == second["access_key"] == "test-only"
    assert "to" not in first and "email" not in second
    assert "Contact : Non renseigné" in first["message"]
    assert f"Contact : {VALID['contact']}" in second["message"]
    for email in outgoing:
        prefix, kind, ref = email["subject"].split(" | ")
        assert (prefix, kind) == ("VidGrab Signalement", "Téléchargement échoué")
        assert re.fullmatch(r"VG-[A-F0-9]{12}", ref)
        assert f"Référence : {ref}" in email["message"]
        assert "Reçu le : 21/12/2026 à 10:30 (Kinshasa, UTC+1)" in email["message"]
        assert VALID["message"] in email["message"]
    assert first["subject"] != second["subject"]


def test_browser_report_prepares_without_relay(monkeypatch):
    public_form_id = "12345678-1234-4abc-8abc-123456789abc"
    monkeypatch.setenv("REPORT_WEB3FORMS_KEY", public_form_id)
    monkeypatch.setattr(reports, "urlopen", lambda *_: (_ for _ in ()).throw(AssertionError("unexpected send")))
    c = client()
    headers = {"Origin": ORIGIN}
    assert c.options("/report/prepare", headers={**headers, "Access-Control-Request-Method": "POST",
                                                 "Access-Control-Request-Headers": "content-type"}).status_code == 200
    r = c.post("/report/prepare", json=VALID, headers=headers)
    assert r.status_code == 200
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["access-control-allow-origin"] == ORIGIN
    form = r.json()["form"]
    assert form["access_key"] == public_form_id
    assert form["subject"].startswith("VidGrab Signalement | Téléchargement échoué | VG-")
    assert VALID["contact"] in form["message"] and VALID["message"] in form["message"]
    assert "to" not in form and "email" not in form
    assert client().post("/report/prepare", json=VALID).status_code == 403
    assert client().post("/report/prepare", json=VALID, headers={"Origin": "https://other.example"}).status_code == 403
    assert client().post("/report/prepare", json={**VALID, "message": ""}, headers=headers).status_code == 422
    monkeypatch.setenv("REPORT_WEB3FORMS_KEY", "not-a-public-form-id")
    assert client().post("/report/prepare", json=VALID, headers=headers).status_code == 503
