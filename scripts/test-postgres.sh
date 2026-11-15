#!/usr/bin/env bash
# Disposable local database only. Never points to a hosted Supabase project.
set -euo pipefail
cd "$(dirname "$0")/.."
unset DOCKER_HOST DOCKER_CONTEXT DOCKER_TLS DOCKER_TLS_VERIFY DOCKER_CERT_PATH
container="voltnest-policy-test-$$"
docker_local() { docker --host=unix:///var/run/docker.sock "$@"; }
cleanup() { docker_local rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker_local info --format '{{.ServerVersion}}' >/dev/null
docker_local run --rm -d --name "$container" -e POSTGRES_PASSWORD=local-disposable-test -e POSTGRES_DB=voltnest_test postgres:17-alpine >/dev/null
for attempt in {1..30}; do
  if docker_local exec "$container" psql -U postgres -d voltnest_test -Atqc 'select 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
run_sql() { docker_local exec -i "$container" psql -X -q -U postgres -d voltnest_test -v ON_ERROR_STOP=1; }
run_sql < tests/postgres-bootstrap.sql
for migration in supabase/migrations/20261019*.sql; do run_sql < "$migration"; done
# Historical simulator guarantees against its original schema, then upgrade in place.
run_sql < tests/postgres.test.sql
run_sql < tests/postgres-upgrade-fixture.sql
for migration in supabase/migrations/*.sql; do
  case "$migration" in *20261019*) continue ;; esac
  case "$migration" in *202611110002*) run_sql < tests/publication-upgrade-fixture.sql ;; esac
  run_sql < "$migration"
  case "$migration" in *202611110002*) run_sql < tests/publication-upgrade.test.sql ;; esac
done
run_sql < tests/postgres-v2.test.sql

run_sql < tests/notifications.test.sql
run_sql < tests/admin-queues.test.sql
run_sql < tests/publication.test.sql
run_sql < tests/audit-validation.test.sql
run_sql < tests/upload-budgets.test.sql
run_sql < tests/upload-concurrency.test.sql
run_sql < tests/readiness.test.sql
