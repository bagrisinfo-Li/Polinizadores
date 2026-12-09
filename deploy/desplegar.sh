#!/usr/bin/env bash
# Uso (en el VPS, desde la raiz del repo):  sudo bash deploy/desplegar.sh
set -euo pipefail
DEST=/var/www/polinizadores
cd "$(dirname "$0")/.."
[ -f deploy/.env ] || { echo "Falta deploy/.env (copia deploy/.env.example)"; exit 1; }
grep -q '^DATA_KEY=.\{40,\}' deploy/.env || { echo "DATA_KEY vacia: genera una con openssl rand -base64 32"; exit 1; }
mkdir -p "$DEST/fotos" "$DEST/data"
# No pisa datos vivos: directorio.json y fotos los administra la API
rsync -a --delete --exclude 'data/directorio.json' --exclude "data/actividades.json" --exclude 'fotos/' --exclude 'data/*.tmp' site/ "$DEST/"
chown -R 1000:1000 "$DEST/fotos" "$DEST/data"     # uid 1000 = usuario "node" del contenedor
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
docker image prune -f >/dev/null
sleep 3; curl -fsS http://127.0.0.1:4010/api/salud && echo " <- API lista"
