"""Kontroly uvnitř API kontejneru bez přesměrování HTTP a bez výpisu dat."""
import json
import re
import sys
from http.client import HTTPConnection
from pathlib import Path

from app.config import get_settings

if not __debug__:
    raise RuntimeError("Kontroly vyžadují zapnuté assert.")

version, *images = sys.argv[1:]
settings = get_settings()
assert settings.mail_mode == "disabled" and not settings.demo_payments
assert settings.secure_cookies and settings.db_name == "qa_v140_smoke"
templates = list(Path("/emails").glob("*.txt"))
assert len(templates) == 7
for template in templates:
    assert template.read_text().strip() and template.with_suffix(".html").read_text().strip()
print("7 párů šablon, MAIL_MODE=disabled, Secure, simulace vypnuté")

API = "127.0.0.1:8000"
WEB = "web:8080"


def get(path, mime, *, host=WEB, code=200, cache=None):
    conn = HTTPConnection(host, timeout=5)
    conn.request("GET", path)
    response = conn.getresponse()
    body = response.read()
    conn.close()
    assert response.status == code, (host, path, response.status)
    types = response.headers.get_all("Content-Type", [])
    assert body and any(t.split(";")[0] == mime for t in types), (path, types)
    if cache:
        actual = response.getheader("Cache-Control")
        assert actual == cache, (path, actual)
        print(path, code, actual)
    return body


for host in (API, WEB):
    def fetch(path):
        return json.loads(get(path, "application/json", host=host,
                              cache="no-store" if host == WEB else None))

    assert fetch("/api/live") == {"status": "ok"}
    health = fetch("/api/health")
    assert health["status"] == health["db"] == "ok"
    schema = fetch("/openapi.json")
    assert schema["info"]["version"] == version and "/api/products" in schema["paths"]
    products = fetch("/api/products?page_size=100")
    assert len(products["items"]) == products["total"] == 20
    assert all(p["parfem_id"] and p["nazev"] for p in products["items"])
    if host == API:
        direct = products
    else:
        assert products == direct
    print(host, "live + MySQL OK, OpenAPI", version, "katalog", products["total"])

assert get("/healthz", "text/plain").strip() == b"ok"
html = get("/", "text/html", cache="no-store")
assert b"<title>VELORA" in html and b'id="root"' in html
for route in ("/index.html", "/ucet"):
    assert get(route, "text/html", cache="no-store") == html
get("/assets/velora-missing.js", "text/html", code=404)
print("Chybějící JS vrátil 404")

immutable = "public, max-age=31536000, immutable"
for ext, mime in (("js", "application/javascript"), ("css", "text/css")):
    path = re.search(r'"/assets/index-[\w-]+\.' + ext + '"', html.decode()).group().strip('"')
    data = get(path, mime, cache=immutable)
    assert len(data) > 1024 and not data.lstrip().startswith(b"<")
    if ext == "css":
        fonts = set(re.findall(r"/fonts/[\w./-]+\.woff2", data.decode()))
        assert len(fonts) == 4
        for font in fonts:
            assert get(font, "font/woff2").startswith(b"wOF2")

assert len(images) == 42
for image in images:
    body = get(image.removeprefix("frontend/public"), "image/webp")
    assert body.startswith(b"RIFF") and body[8:12] == b"WEBP"
print("Nginx OK, SPA, JS, CSS, 4 WOFF2, 42 WebP")
