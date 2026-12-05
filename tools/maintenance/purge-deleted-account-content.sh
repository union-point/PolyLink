#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
  printf 'Usage: bash %s SQL_CONTAINER DATABASE BACKUP_DIRECTORY\n' "$0"
}

fail() {
  printf 'Cleanup stopped: %s\n' "$1" >&2
  exit 1
}

if [[ ${1:-} == --help && $# -eq 1 ]]; then
  usage
  printf 'Stop application access first and leave the local SQL Server container running.\n'
  exit 0
fi
if [[ $# -ne 3 ]]; then
  usage >&2
  exit 2
fi

container=$1
database=$2
backup_directory=$3
if [[ ! $container =~ ^[[:alnum:]][[:alnum:]_.-]*$ || ! $database =~ ^[a-zA-Z0-9_-]{1,128}$ ]]; then
  printf 'Specify a container name or ID and a database name with letters, digits, underscores or hyphens.\n' >&2
  exit 2
fi

repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
printf 'Checking Docker for SQL Server container %s\n' "$container"
docker_context=$(docker context show) || fail 'could not read the active Docker context.'
docker_endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}' "$docker_context") ||
  fail "could not inspect Docker context '$docker_context'."
if [[ $docker_endpoint != unix://* || ${DOCKER_HOST:-unix://} != unix://* ]]; then
  printf 'Run this script on the Docker host with a local Docker context.\n' >&2
  exit 2
fi
published=$(docker port "$container" 1433/tcp) ||
  fail "could not read the SQL port for container '$container'. Use the container name shown by docker ps."
port=$(printf '%s\n' "$published" | awk '/^(127\.0\.0\.1|0\.0\.0\.0):[0-9]+$/ {sub(/^.*:/, ""); print; exit}')
if [[ -z $port ]]; then
  printf 'The container must publish SQL Server on the local IPv4 host.\n' >&2
  exit 2
fi

export DB_HOST=127.0.0.1 DB_PORT="$port" DB_NAME="$database" DB_TRUST_SERVER_CERTIFICATE=true
if [[ -n ${MIGRATION_DB_USERNAME:-} || -n ${MIGRATION_DB_PASSWORD:-} ]]; then
  [[ -n ${MIGRATION_DB_USERNAME:-} && -n ${MIGRATION_DB_PASSWORD:-} ]] ||
    fail 'set both MIGRATION_DB_USERNAME and MIGRATION_DB_PASSWORD to use credentials from the environment.'
  printf 'Using SQL migration credentials from the environment\n'
else
  printf 'Checking SQL Server credentials in container %s\n' "$container"
  MIGRATION_DB_USERNAME=sa
  MIGRATION_DB_PASSWORD=$(docker exec "$container" printenv MSSQL_SA_PASSWORD) ||
    fail "could not read MSSQL_SA_PASSWORD from container '$container'. Set MIGRATION_DB_USERNAME and MIGRATION_DB_PASSWORD in the local environment."
  [[ -n $MIGRATION_DB_PASSWORD ]] ||
    fail "MSSQL_SA_PASSWORD is empty in container '$container'. Set MIGRATION_DB_USERNAME and MIGRATION_DB_PASSWORD in the local environment."
fi
export MIGRATION_DB_USERNAME MIGRATION_DB_PASSWORD

sql() {
  SQLCMDPASSWORD="$MIGRATION_DB_PASSWORD" docker exec -i --env SQLCMDPASSWORD "$container" \
    /opt/mssql-tools18/bin/sqlcmd -S localhost -d "$database" -U "$MIGRATION_DB_USERNAME" -C -b
}

maintenance() {
  "$repo/backend/mvnw" -B -q -f "$repo/backend/pom.xml" \
    -Dstyle.color=never exec:java \
    -Dexec.mainClass=am.polylink.chat.MessengerMaintenanceCommand "-Dexec.args=$1"
}

printf 'Target database %s in container %s on port %s\n' "$database" "$container" "$port"
sql <<'SQL'
IF EXISTS (
    SELECT 1 FROM auth.AccountSecurity a
    WHERE a.AdmissionStatus='DELETED'
      AND NOT EXISTS (SELECT 1 FROM auth.AccountDeletions d WHERE d.UserId=a.UserId)
)
    THROW 51000, 'A deleted account is missing its ledger entry. Reconcile the ledger before replay.', 1;
SELECT TOP (0) PostId FROM dbo.Posts;
SELECT TOP (0) CommentId FROM dbo.PostComments;
SELECT TOP (0) TopicId FROM dbo.ForumTopics;
SELECT TOP (0) ReplyId FROM dbo.ForumReplies;
SQL

printf 'Compiling the maintenance command\n'
"$repo/backend/mvnw" -B -q -f "$repo/backend/pom.xml" compile
mkdir -p -- "$backup_directory"
output=$(cd -- "$backup_directory" && mktemp -d "$PWD/deleted-account-cleanup.XXXXXXXX")
if [[ $output == *\"* ]]; then
  printf 'Use a backup directory whose path contains no double quotes.\n' >&2
  exit 2
fi
container_backup="/var/opt/mssql/data/${output##*/}.bak"
printf 'Saving backup and ledger to %s\n' "$output"

sql <<SQL
BACKUP DATABASE [$database] TO DISK = N'$container_backup' WITH COPY_ONLY, CHECKSUM;
RESTORE VERIFYONLY FROM DISK = N'$container_backup' WITH CHECKSUM;
SQL
docker cp "$container:$container_backup" "$output/before-cleanup.bak"
test -s "$output/before-cleanup.bak"
docker exec "$container" unlink "$container_backup"

printf 'Exporting and replaying the deletion ledger\n'
maintenance export-deletions > "$output/ledger-export.log" ||
  fail "could not export the deletion ledger. See '$output/ledger-export.log'."
python3 - "$output" <<'PY'
import json
import re
import sys
from pathlib import Path

output = Path(sys.argv[1])
raw = (output / "ledger-export.log").read_text()
ledger = json.loads(re.sub(r"\x1b\[[0-9;]*m", "", raw))
if not isinstance(ledger, dict) or ledger.keys() != {"userIds"} or not isinstance(ledger["userIds"], list):
    raise SystemExit("Invalid deletion ledger export")
(output / "deletion-ledger.json").write_text(json.dumps(ledger) + "\n")
PY
maintenance "replay-deletions \"$output/deletion-ledger.json\""

sql <<'SQL'
SET NOCOUNT ON;
DECLARE @remaining TABLE (ContentType varchar(16), Remaining int);
INSERT @remaining
SELECT 'Posts', COUNT(*) FROM dbo.Posts p
JOIN auth.AccountSecurity a ON a.UserId=p.UserId WHERE a.AdmissionStatus='DELETED'
UNION ALL
SELECT 'PostComments', COUNT(*) FROM dbo.PostComments c
JOIN auth.AccountSecurity a ON a.UserId=c.UserId WHERE a.AdmissionStatus='DELETED'
UNION ALL
SELECT 'ForumTopics', COUNT(*) FROM dbo.ForumTopics t
JOIN auth.AccountSecurity a ON a.UserId=t.UserId WHERE a.AdmissionStatus='DELETED'
UNION ALL
SELECT 'ForumReplies', COUNT(*) FROM dbo.ForumReplies r
JOIN auth.AccountSecurity a ON a.UserId=r.UserId WHERE a.AdmissionStatus='DELETED';
SELECT ContentType, Remaining FROM @remaining;
IF EXISTS (SELECT 1 FROM @remaining WHERE Remaining<>0)
    THROW 51000, 'Discussion content remains. Keep the application stopped and investigate.', 1;
SQL
printf 'Verified cleanup. Backup and deletion ledger are in %s\n' "$output"
