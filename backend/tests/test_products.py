"""Testy katalogu – filtry, radeni, stránkovani, validace, 404.

Data sedí na fixture v conftest.py (6 parfemů). Pozor: SQLite LIKE je u ASCII
ne citlivá na velikost – proto hledani "coco" i "COCO" sedí, stejně jako na
MySQL s collation _ai_ci.
"""
import pytest


def _ids(page):
    return [item["parfem_id"] for item in page["items"]]


def test_list_products_default(client):
    r = client.get("/api/products")
    assert r.status_code == 200
    page = r.json()
    assert page["total"] == 6
    assert page["page"] == 1 and page["page_size"] == 12 and page["pages"] == 1
    assert len(page["items"]) == 6
    first = page["items"][0]
    # setazeni podle ceny vzestupne: nejmíň drahy je Bright Crystal (1790)
    assert first["parfem_id"] == 3
    assert first["cena"] == 1790.0
    # JOIN musí vracet nazvy znacky/kategorie + urceni
    assert first["znacka_nazev"] == "Versace"
    assert first["kategorie_nazev"] == "Květinové"
    assert first["urceni"] == "damska"


def test_search_by_name(client):
    r = client.get("/api/products", params={"q": "coco"})
    assert r.status_code == 200
    assert _ids(r.json()) == [2]
    # velka pismena na MySQL i SQLite (ASCII) matched
    r = client.get("/api/products", params={"q": "COCO"})
    assert _ids(r.json()) == [2]


def test_search_no_match(client):
    r = client.get("/api/products", params={"q": "neexistenci nazev"})
    assert r.status_code == 200
    assert r.json()["total"] == 0 and r.json()["items"] == []


def test_search_escapes_like_wildcards(client):
    """`%` ve vstupu nesmi znamenat 'vse' – musime ho escapovat."""
    r = client.get("/api/products", params={"q": "%"})
    assert r.json()["total"] == 0


def test_filter_brand(client):
    r = client.get("/api/products", params={"znacka_id": 1})
    assert _ids(r.json()) == [1, 4]  # Dior – Sauvage + Bleu


def test_filter_category(client):
    r = client.get("/api/products", params={"kategorie_id": 1})
    # defaultní řazení cena_asc: 1790(id3), 2390(id6), 3690(id2)
    assert _ids(r.json()) == [3, 6, 2]


def test_filter_koncentrace(client):
    r = client.get("/api/products", params={"koncentrace": "EDT"})
    assert _ids(r.json()) == [3]


def test_filter_urceni(client):
    r = client.get("/api/products", params={"urceni": "panska"})
    # Dřevité (panska): id1 (3190) a id5 (2990) – cena_asc ⇒ 2990 dřív
    assert _ids(r.json()) == [5, 1]


def test_filter_price_range(client):
    r = client.get("/api/products", params={"cena_min": 3000, "cena_max": 3500})
    assert _ids(r.json()) == [1, 4]  # 3190 a 3490


def test_filter_combination(client):
    r = client.get(
        "/api/products",
        params={"znacka_id": 2, "kategorie_id": 1, "cena_min": 3000},
    )
    assert _ids(r.json()) == [2]


def test_sort_cena_desc(client):
    r = client.get("/api/products", params={"sort": "cena_desc"})
    assert _ids(r.json()) == [2, 4, 1, 5, 6, 3]


def test_sort_hodnoceni_desc(client):
    r = client.get("/api/products", params={"sort": "hodnoceni_desc"})
    # NULL hodnoceni (parfem 4) je na MySQL u DESC az posledni; SQLite NULLy
    # jsou na ASC az prvni, tudiz u DESC az posledni – overime jen horni hrani.
    ids = _ids(r.json())
    assert ids[:2] == [1, 2]  # 4.80, 4.75
    assert ids[-1] == 4  # NULL az nakonec


def test_sort_nazev_asc(client):
    r = client.get("/api/products", params={"sort": "nazev_asc"})
    # SQLite řadí binárně (ASCII): "Bleu" < "Bright" < "Coco" < "Fame" < "Sauvage" < "Uomo"
    assert _ids(r.json()) == [4, 3, 2, 6, 1, 5]


def test_pagination(client):
    r = client.get("/api/products", params={"page_size": 2, "page": 2})
    page = r.json()
    assert page["total"] == 6 and page["pages"] == 3
    assert page["page"] == 2
    assert _ids(page) == [5, 1]  # cena_asc: 1790,2390 | 2990,3190 | 3490,3690
    # strana za koncem – prazdny seznam, korektni obalka (ne chyba)
    r = client.get("/api/products", params={"page_size": 2, "page": 99})
    assert r.status_code == 200
    assert r.json()["items"] == [] and r.json()["total"] == 6


@pytest.mark.parametrize(
    "params",
    [
        {"page": 0},
        {"page_size": 0},
        {"page_size": 1000},
        {"sort": "blbost"},
        {"koncentrace": "XXXX"},
        {"urceni": "XXXX"},
        {"cena_min": -1},
        {"znacka_id": 0},
    ],
)
def test_invalid_params_422(client, params):
    r = client.get("/api/products", params=params)
    assert r.status_code == 422


def test_product_detail(client):
    r = client.get("/api/products/1")
    assert r.status_code == 200
    d = r.json()
    assert d["nazev"] == "Sauvage Eau de Parfum"
    assert d["popis"] == "Aromatická vůně."
    assert d["znacka"]["nazev"] == "Dior"
    assert d["znacka"]["rok_zalozeni"] == 1946
    assert d["kategorie"]["urceni"] == "panska"
    assert d["kategorie"]["aktivni"] is True


def test_product_detail_hodnoceni_none(client):
    r = client.get("/api/products/4")
    assert r.status_code == 200
    assert r.json()["hodnoceni"] is None
    assert r.json()["skladem"] == 0


def test_product_detail_404(client):
    r = client.get("/api/products/999")
    assert r.status_code == 404
    assert "999" in r.json()["detail"]


def test_product_detail_invalid_id(client):
    r = client.get("/api/products/0")
    assert r.status_code == 422  # Path(ge=1)
