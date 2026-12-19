"""Testy slovníčkových endpointů /api/brands a /api/categories."""


def test_brands_with_counts(client):
    r = client.get("/api/brands")
    assert r.status_code == 200
    brands = r.json()
    assert [b["nazev"] for b in brands] == ["Chanel", "Dior", "Versace"]  # setříděné podle nazvu
    by_nazev = {b["nazev"]: b for b in brands}
    assert by_nazev["Dior"]["pocet_parfmu"] == 2
    assert by_nazev["Chanel"]["pocet_parfmu"] == 2
    assert by_nazev["Versace"]["pocet_parfmu"] == 2
    assert by_nazev["Dior"]["rok_zalozeni"] == 1946
    assert by_nazev["Dior"]["zeme_puvodu"] == "FR"


def test_categories_with_counts(client):
    r = client.get("/api/categories")
    assert r.status_code == 200
    cats = {c["nazev"]: c for c in r.json()}
    assert cats["Květinové"]["urceni"] == "damska"
    assert cats["Květinové"]["pocet_parfmu"] == 3
    assert cats["Citrusové"]["popis"] is None
    assert cats["Citrusové"]["aktivni"] is True  # tinyint 1 → bool


def test_health_openapi_available(client):
    """Swagger musí existovat – OpenAPI jeGenerovano FastAPI automaticky."""
    r = client.get("/openapi.json")
    assert r.status_code == 200
    paths = r.json()["paths"]
    for expected in ["/api/health", "/api/products", "/api/products/{parfem_id}", "/api/brands", "/api/categories"]:
        assert expected in paths
