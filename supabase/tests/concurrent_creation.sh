#!/usr/bin/env bash
# Run only against an already migrated disposable PostgreSQL database on a local socket.
set -euo pipefail
: "${PGHOST:?Set PGHOST to the local Unix socket directory of the disposable server}"
: "${PGDATABASE:?Set PGDATABASE to silvestre_test or silvestre_test_*}"
if [[ $PGHOST != /* || ! $PGDATABASE =~ ^silvestre_test(_[a-zA-Z0-9_]+)?$ ]]; then
  echo "This test requires a local Unix socket and a disposable silvestre_test database." >&2
  exit 1
fi
unset PGHOSTADDR PGSERVICE
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
psql_args=(-X -qAt -v ON_ERROR_STOP=1 -h "$PGHOST" -d "$PGDATABASE")
race_id="race-$(date +%s)-$$"

create_request() {
  local action=$1 payload=$2 log=$3
  psql "${psql_args[@]}" -v action="$action" -v payload="$payload" >"$log" 2>&1 <<'SQL'
\set VERBOSITY verbose
set role service_role;
begin;
select public.silvestre_admin(:'action', :'payload'::jsonb, '2099-12-24');
-- Hold the transaction lock while the competing connection attempts creation.
select pg_sleep(0.3);
commit;
SQL
}

race() {
  local action=$1 id=$2 first=$3 second=$4 table=$5
  local a b status_a=0 status_b=0 expected actual
  create_request "$action" "$first" "$work/a.log" & a=$!
  create_request "$action" "$second" "$work/b.log" & b=$!
  wait "$a" || status_a=$?
  wait "$b" || status_b=$?
  if [[ $status_a = 0 && $status_b != 0 ]]; then
    expected="Winner A"
    grep -Fq 'PT409' "$work/b.log" || { cat "$work/b.log" >&2; exit 1; }
  elif [[ $status_b = 0 && $status_a != 0 ]]; then
    expected="Winner B"
    grep -Fq 'PT409' "$work/a.log" || { cat "$work/a.log" >&2; exit 1; }
  else
    cat "$work/a.log" "$work/b.log" >&2
    echo "Expected exactly one successful creation for $action." >&2
    exit 1
  fi
  if [[ $table = items ]]; then
    actual=$(psql "${psql_args[@]}" -v id="$id" <<'SQL'
select title from silvestre.items where id=:'id';
SQL
)
  else
    actual=$(psql "${psql_args[@]}" -v id="$id" <<'SQL'
select data->>'title' from silvestre.recipes where id=:'id';
SQL
)
  fi
  [[ $actual = "$expected" ]] || { echo "The winning record was overwritten." >&2; exit 1; }
  echo "PASS: two concurrent $action requests, one created and one PT409; winning title preserved."
}

id="$race_id-task"
race saveChecklistItem "$id" \
  "{\"creationId\":\"$id\",\"shift\":\"apertura\",\"station\":\"barra\",\"title\":\"Winner A\",\"order\":1,\"required\":true}" \
  "{\"creationId\":\"$id\",\"shift\":\"apertura\",\"station\":\"barra\",\"title\":\"Winner B\",\"order\":1,\"required\":true}" items

id="$race_id-recipe"
recipe_fields='"category":"barra","summary":"","media":{"url":null,"alt":""},"ingredients":[],"steps":[],"statusNote":{"label":"Fixture","body":"","updatedAt":"2026-12-26T00:00:00Z"}'
race saveRecipe "$id" \
  "{\"creationId\":\"$id\",\"slug\":\"$id\",\"title\":\"Winner A\",$recipe_fields}" \
  "{\"creationId\":\"$id\",\"slug\":\"$id\",\"title\":\"Winner B\",$recipe_fields}" recipes
