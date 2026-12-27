#!/bin/sh
# Gera um backup completo do banco em formato personalizado do pg_dump.
# Uso no computador: sh scripts/backup.sh
set -eu

mkdir -p backups
file="backups/persch-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres pg_dump -U postgres -Fc persch >"$file"
echo "$file"
