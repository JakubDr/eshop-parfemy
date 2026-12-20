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


def test_shipping_methods_from_db(client):
    """/api/shipping vrací způsoby dopravy z DB seřazené podle ceny; tinyint
    příznaky (sledovani/dobirka) se převádějí na bool. Checkout si z nich
    klient vybírá jen doprava_id – cenu nikdy neposílá."""
    r = client.get("/api/shipping")
    assert r.status_code == 200
    shipping = r.json()
    assert [s["cena"] for s in shipping] == [69.0, 109.0]  # levnější doprava první
    levnejsi = shipping[0]
    assert levnejsi["nazev"] == "Zásilkovna – výdejna"
    assert levnejsi["dopravce_nazev"] == "PPL"
    assert levnejsi["odhad_dni"] == 2
    assert levnejsi["sledovani"] is False and levnejsi["dobirka"] is False
    drahsi = shipping[1]
    assert drahsi["nazev"] == "PPL – doručení na adresu"
    assert drahsi["cena"] == 109.0 and drahsi["odhad_dni"] == 1
    assert drahsi["sledovani"] is True and drahsi["dobirka"] is True
    # každý záznam má doprava_id vhodné pro checkout payload
    assert all(isinstance(s["doprava_id"], int) and s["doprava_id"] >= 1 for s in shipping)


def test_health_openapi_available(client):
    """Swagger musí existovat – OpenAPI jeGenerovano FastAPI automaticky."""
    r = client.get("/openapi.json")
    assert r.status_code == 200
    paths = r.json()["paths"]
    for expected in ["/api/health", "/api/products", "/api/products/{parfem_id}", "/api/brands", "/api/categories", "/api/shipping"]:
        assert expected in paths
