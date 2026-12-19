# Backend obraz – FastAPI aplikace
# Pouzijeme konkretni verzi Pythonu (ne `latest`), aby se build nesesunul.
FROM python:3.12-slim

WORKDIR /app

# Bez bufovaného výstupu – logy prudi rovnou do `docker compose logs`
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Nejprve jen zavislosti (vyuziti cache pri opakovanych buildech)
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# A az pak vlastni kod
COPY app ./app
COPY alembic.ini ./
COPY alembic ./alembic
COPY healthcheck.py ./

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
