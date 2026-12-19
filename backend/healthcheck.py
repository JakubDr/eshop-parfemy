"""Kontejnerovy healthcheck – vola /api/health a podle toho vraci navratovy kod.
Pouziti v docker-compose: test: ["CMD", "python", "healthcheck.py"]
"""
import sys
import urllib.request

try:
    with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=5) as resp:
        sys.exit(0 if resp.status == 200 else 1)
except Exception:
    sys.exit(1)
