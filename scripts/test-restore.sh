#!/bin/sh
# Restaura um backup num banco temporário e compara a contagem das tabelas.
# Uso: sh scripts/test-restore.sh [arquivo]   (sem arquivo, gera um backup agora)
set -eu

file="${1:-$(sh scripts/backup.sh)}"
target=persch_restore_test
psql() { docker compose exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }

counts() {
  for table in tenants users students enrollments enrollment_history attendance_records scores; do
    echo "$table $(psql -d "$1" -c "select count(*) from $table")"
  done
}

psql -d postgres -c "drop database if exists $target"
psql -d postgres -c "create database $target owner persch_owner"
docker compose exec -T postgres pg_restore -U postgres --exit-on-error -d "$target" <"$file"

original="$(counts persch)"
restored="$(counts $target)"
psql -d postgres -c "drop database $target"

echo "$restored"
if [ "$original" != "$restored" ]; then
  echo "Contagens diferentes do banco atual (normal se houve uso depois do backup)." >&2
  exit 1
fi
echo "Restauração conferida: $file"
