#!/bin/sh
# Cria os dois usuários do banco:
#   persch_owner  dono das tabelas, usado só por migrations e tarefas administrativas
#   persch_app    usado pela aplicação; não é dono de nada e não ignora RLS
# Roda uma vez, na criação do volume (e no CI).
set -eu

psql -v ON_ERROR_STOP=1 \
  -v owner_password="$DB_OWNER_PASSWORD" \
  -v app_password="$DB_APP_PASSWORD" \
  --username "${POSTGRES_USER:-postgres}" <<'SQL'
/* CREATEDB é exigido pelo Prisma para o banco temporário das migrations. */
CREATE ROLE persch_owner LOGIN CREATEDB NOSUPERUSER NOBYPASSRLS PASSWORD :'owner_password';
CREATE ROLE persch_app LOGIN NOCREATEDB NOSUPERUSER NOBYPASSRLS PASSWORD :'app_password';
CREATE DATABASE persch OWNER persch_owner;
CREATE DATABASE persch_test OWNER persch_owner;
SQL
