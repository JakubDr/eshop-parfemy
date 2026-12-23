"""Testy kontrolniho endpointu /api/health."""
from sqlalchemy.exc import SQLAlchemyError

from app.db import get_db


def test_health_ok(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"
    assert body["db_check_ms"] >= 0


def test_health_db_down_returns_503(client):
    """Simulujeme spadlou databázi – endpoint musí vrátit 503, ne 500/traceback."""

    class BrokenSession:
        def execute(self, *args, **kwargs):
            raise SQLAlchemyError("simulovaná chyba spojení")

        def close(self):
            pass

    app_overrides = client.app.dependency_overrides
    app_overrides[get_db] = lambda: BrokenSession()
    try:
        assert client.get("/api/live").status_code == 200
        r = client.get("/api/health")
        assert r.status_code == 503
        assert "databáze" in r.json()["detail"].lower()
    finally:
        app_overrides.pop(get_db, None)
