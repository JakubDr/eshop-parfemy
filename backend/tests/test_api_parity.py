"""
Paritni test: KAŽDÁ cesta+metoda, kterou frontend (src/api.ts) volá, musí
existovat v OpenAPI backendu. Lapne preklep v ceste nebo metodu, kterou by
prohlizec poslal na neexistující endpoint. Metadata FastAPI – nepotrebuje DB.
"""
from app.main import app

# (metoda, cesta) přesne tak, jak je volá src/api.ts – pri zmene frontendu
# sem pridej/remove odpovídající rádek, aby test zustal pravdivý.
VOLANI = [
    ("get", "/api/health"),
    ("get", "/api/brands"),
    ("get", "/api/categories"),
    ("get", "/api/shipping"),
    ("get", "/api/products"),
    ("get", "/api/products/{parfem_id}"),
    ("post", "/api/auth/register"),
    ("post", "/api/auth/login"),
    ("post", "/api/auth/password"),
    ("get", "/api/auth/recovery"),
    ("post", "/api/auth/forgot-password"),
    ("post", "/api/auth/reset-password"),
    ("post", "/api/admin/customers/{zakaznik_id}/reset-password"),
    ("get", "/api/auth/me"),
    ("patch", "/api/auth/me"),
    ("get", "/api/cart"),
    ("post", "/api/cart/items"),
    ("patch", "/api/cart/items/{parfem_id}"),
    ("delete", "/api/cart/items/{parfem_id}"),
    ("get", "/api/guest/cart"),
    ("post", "/api/guest/cart/items"),
    ("patch", "/api/guest/cart/items/{pid}"),
    ("delete", "/api/guest/cart/items/{pid}"),
    ("post", "/api/guest/merge"),
    ("post", "/api/guest/orders"),
    ("get", "/api/guest/orders/{oid}"),
    ("post", "/api/guest/orders/{oid}/simulation"),
    ("post", "/api/orders/{oid}/simulation"),
    ("post", "/api/orders"),
    ("get", "/api/orders"),
    ("get", "/api/orders/{objednavka_id}"),
    ("get", "/api/admin/orders"),
    ("get", "/api/admin/orders/{objednavka_id}"),
    ("patch", "/api/admin/orders/{objednavka_id}/status"),
    ("get", "/api/admin/prehled"),
    ("get", "/api/admin/customers"),
    ("get", "/api/admin/customers/{zakaznik_id}"),
    ("patch", "/api/admin/customers/{zakaznik_id}"),
    ("post", "/api/admin/customers/{zakaznik_id}/deactivate"),
    ("post", "/api/admin/customers/{zakaznik_id}/activate"),
    ("get", "/api/admin/products"),
    ("post", "/api/admin/products"),
    ("get", "/api/admin/products/{parfem_id}"),
    ("patch", "/api/admin/products/{parfem_id}"),
    ("post", "/api/admin/products/{parfem_id}/stock"),
    ("get", "/api/admin/stock/pohyby"),
]


def test_frontend_calls_exist_in_openapi():
    paths = app.openapi()["paths"]
    chybejici = []
    for method, cesta in VOLANI:
        if cesta not in paths:
            chybejici.append(f"chybi cesta: {cesta}")
        elif method not in paths[cesta]:
            chybejici.append(f"chybi metoda: {method.upper()} {cesta}")
    assert not chybejici, "Frontend volá endpointy, které backend nemá:\n" + "\n".join(chybejici)
