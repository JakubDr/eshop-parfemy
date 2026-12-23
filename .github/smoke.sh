#!/usr/bin/env bash
# Pouze pro jednorázový runner. Žádné porty na hostiteli ani přístup ven.
set -euo pipefail
backend=${1:?}
frontend=${2:?}
echo "Smoke: $backend $frontend"
docker network create --internal smoke
trap 'docker rm -f web api db >/dev/null; docker network rm smoke >/dev/null' EXIT

DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET_KEY=$(openssl rand -hex 48)
export DB_PASSWORD JWT_SECRET_KEY
MYSQL_ROOT_PASSWORD=$DB_PASSWORD docker run -d --name db --network smoke \
  -e MYSQL_ROOT_PASSWORD mysql:8.4
mysql_ci() {
  docker exec -i db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -h127.0.0.1 -uroot'
}
for i in {1..60}; do
  if mysql_ci <<< 'SELECT 1' 2>/dev/null; then break; fi
  sleep 1
done
# Stejná fiktivní data jako v integračních testech.
sed '1,2s/eshop_parfemy/qa_v140_smoke/g' db/initdb/01-eshop_parfemy.sql | mysql_ci

runtime=(--network smoke --read-only --tmpfs /tmp --cap-drop ALL)
api=("${runtime[@]}" -e DB_HOST=db -e DB_NAME=qa_v140_smoke -e DB_USER=root
     -e DB_PASSWORD -e JWT_SECRET_KEY "$backend")
docker run --rm "${api[@]}" sh -ec 'python -m alembic stamp 0001_baseline && python -m alembic upgrade head'
docker run -d --name api "${api[@]}"
docker run -d --name web "${runtime[@]}" --tmpfs /etc/nginx/conf.d:uid=101 \
  --tmpfs /var/cache/nginx:uid=101 -e BACKEND_HOST=api -e BACKEND_PORT=8000 "$frontend"

for name in api web; do
  for i in {1..30}; do
    status=$(docker inspect -f '{{.State.Status}}/{{.State.Health.Status}}' "$name")
    [[ "$status" == running/starting ]] || break
    sleep 1
  done
  echo "$name: $status"
  [[ "$status" == running/healthy ]]
  docker exec "$name" sh -ec 'test "$(id -u)" -ne 0'
done
docker exec web nginx -t
version=$(node -p "require('./frontend/package.json').version")
docker exec -i api python - "$version" frontend/public/velora/*/*.webp \
  frontend/public/velora/*.webp < .github/smoke.py
