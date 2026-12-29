#!/usr/bin/env bash
# Run only on disposable hosted runners. Never attach a developer's volumes.
set -Eeuo pipefail
umask 077
[[ ${GITHUB_ACTIONS:-} == true && ${SV_RUNNER:-} == github-hosted ]]
work=$(mktemp -d)
export COMPOSE_PROJECT_NAME="svci-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
source_project=$COMPOSE_PROJECT_NAME
export SV_ADMIN_PASSWORD SV_APP_PASSWORD
SV_ADMIN_PASSWORD=$(openssl rand -hex 24)
SV_APP_PASSWORD=$(openssl rand -hex 24)
password="Sv!$(openssl rand -hex 24)"
for value in "$SV_ADMIN_PASSWORD" "$SV_APP_PASSWORD" "$password"; do echo "::add-mask::$value"; done

api=http://127.0.0.1:5217/api
stage=setup
trap 'echo "::error::Rehearsal failed during $stage at line $LINENO"' ERR
ready() {
  for url in http://127.0.0.1:5217/health http://127.0.0.1:3000/; do
    curl -fsS --retry 10 --retry-all-errors --retry-delay 2 --max-time 10 -o /dev/null "$url"
  done
}
post() {
  curl -fsS -H 'X-SoundVault: 1' -b "$work/session" -c "$work/session" "$@"
}
login() {
  post --json "$(jq -n --arg password "$password" '{name:"owner",$password}')" "$api/account/login"
}
check_library() {
  curl -fsS -b "$work/session" "$api/account/session" | jq -e '.role=="Owner" and .used==16044 and .quota==3221225472'
  curl -fsS -b "$work/session" "$api/assets" | jq -e --arg id "$id" --arg project "$project" \
    '.total==1 and .items[0].id==$id and .items[0].projectId==$project and .items[0].tags==["wood"]'
  curl -fsS -b "$work/session" "$api/assets/$id/download" -o "$work/check.wav"
  cmp "$work/clip.wav" "$work/check.wav"
  test "$(curl -sS -b "$work/session" --range 0-43 -o "$work/header" -w '%{http_code}' "$api/assets/$id/audio")" = 206
  head -c 44 "$work/clip.wav" | cmp - "$work/header"
}
sql() {
  docker compose exec -T db psql -XAt -v ON_ERROR_STOP=1 -U postgres -d soundvault -c "$1"
}

stage=build
docker compose config --quiet
docker compose --profile tools build api web migrate
docker compose run --rm -T migrate
docker compose up -d api web
ready
stage=permissions
for service in api web db; do
  container=$(docker compose ps -q "$service")
  arch=$(docker image inspect "$(docker inspect -f '{{.Image}}' "$container")" -f '{{.Architecture}}')
  echo "$service $arch"
  test "$arch" = "$EXPECTED_ARCH"
done
test -z "$(docker port "$(docker compose ps -q db)")"
test "$(docker compose port api 8080)" = 127.0.0.1:5217
test "$(docker compose port web 3000)" = 127.0.0.1:3000
for service in api web; do
  uid=$(docker compose exec -T "$service" id -u)
  [[ $uid =~ ^[1-9][0-9]*$ ]]
done
test "$(sql "select rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls from pg_roles where rolname='sv_app'")" = f
sql "select pg_get_userbyid(datdba) from pg_database where datname='soundvault'"
test "$(sql "select current_setting('server_version_num')::int / 10000")" = 17
test "$(curl -sS -o /dev/null -w '%{http_code}' "$api/assets")" = 401

stage=authentication
code=$(docker compose run --rm -T api --bootstrap-owner | tail -1)
echo "::add-mask::$code"
touch "$work/session"
post --json "$(jq -n --arg password "$password" --arg code "$code" '{name:"owner",$password,$code}')" "$api/account/activate"
login
stage=upload
python3 - "$work/clip.wav" <<'PY'
import sys, wave
with wave.open(sys.argv[1], 'wb') as clip:
    clip.setparams((1, 1, 8000, 0, 'NONE', ''))
    clip.writeframes(bytes([240] + [128]*3999)*4)
PY
project=$(post --json '{"name":"Rehearsal"}' "$api/projects" | jq -er .id)
id=$(post -F "file=@$work/clip.wav" -F "projectId=$project" -F tags=wood "$api/assets" | jq -er .id)
check_library
stage=recreation
declare -A previous
for service in db api web; do previous[$service]=$(docker compose ps -q "$service"); done
docker compose up -d --force-recreate db api web
ready
for service in db api web; do
  test "${previous[$service]}" != "$(docker compose ps -q "$service")"
done
# The original session must still decrypt, without signing in again.
check_library

stage=backup
docker compose stop web api
mkdir "$work/backup"
docker compose exec -T db pg_dump -U postgres -d soundvault -Fc > "$work/backup/library.dump"
docker compose run --rm -T --no-deps --entrypoint tar api -C /library -cf - audio > "$work/backup/audio.tar"
export RESTIC_REPOSITORY="$work/repository" RESTIC_PASSWORD_FILE="$work/restic.pass"
openssl rand -hex 32 > "$RESTIC_PASSWORD_FILE"
(
  cd "$work/backup"
  sha256sum library.dump audio.tar > SHA256SUMS
  restic init
  restic backup .
  restic check --read-data
)
restic restore latest --target "$work/restored"
(cd "$work/restored" && sha256sum -c SHA256SUMS)

stage=restore
export COMPOSE_PROJECT_NAME="$source_project-restore"
for service in api web; do
  docker tag "$source_project-$service" "$COMPOSE_PROJECT_NAME-$service"
done
docker compose up -d --wait db
test "$(sql "select count(*) from pg_tables where schemaname='public'")" = 0
docker compose exec -T db pg_restore -U postgres -d soundvault --exit-on-error --single-transaction < "$work/restored/library.dump"
docker compose run --rm -T --no-deps --entrypoint tar api -C /library -xf - < "$work/restored/audio.tar"
docker compose up -d api web
ready
# A fresh key ring must reject the cookie that survived recreation.
test "$(curl -sS -b "$work/session" -o /dev/null -w '%{http_code}' "$api/account/session")" = 401
login
check_library
stage=waveform
SV_TEST_PASSWORD="$password" node .github/scripts/check-waveform.mjs
stage=production-cookie
# Only the origin configuration changes. No DNS, proxy or external connection.
export SV_FRONTEND_ORIGIN=https://studio.invalid
docker compose up -d --no-deps --force-recreate api
ready
test "$(curl -sS -o /dev/null -w '%{http_code}' -H 'Origin: https://other.invalid' "$api/assets")" = 403
post --json "$(jq -n --arg password "$password" '{name:"owner",$password}')" -D "$work/headers" "$api/account/login"
for flag in secure httponly samesite=strict; do
  grep -Eiq "^set-cookie: sv[.]session=.*; $flag(;|[[:space:]]|$)" "$work/headers"
done
echo "Verified $EXPECTED_ARCH recreation, encrypted restore, original bytes and seeking."
