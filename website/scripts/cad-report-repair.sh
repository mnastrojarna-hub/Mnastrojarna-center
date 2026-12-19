#!/usr/bin/env bash
set -euo pipefail
umask 077

resume=false
if [[ "${1:-}" == --resume && $# == 1 ]]; then
  resume=true
elif (( $# != 0 )); then
  printf '%s\n' 'Použití: bash cad-report-repair.sh [--resume]' >&2
  exit 1
fi

scripts=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
repo=$(git -C "$scripts" rev-parse --show-toplevel)
state=$(realpath -e -- "${CAD_FEEDBACK_DIR:?Zadejte soukromou složku pro frontu mimo repozitář.}")
case "$state/" in
  "$repo/"*) printf '%s\n' 'Fronta musí zůstat mimo pracovní kopii repozitáře.' >&2; exit 1 ;;
esac
if [[ ! -d "$state" || $(stat -c '%a' -- "$state") != 700 ]]; then
  printf '%s\n' 'Složka fronty musí mít oprávnění 0700.' >&2
  exit 1
fi

assistant=${CAD_FEEDBACK_ASSISTANT:?Zvolte codex nebo claude.}
case "$assistant" in
  codex|claude) command -v "$assistant" >/dev/null ;;
  *) printf '%s\n' 'Povoleny jsou volby codex a claude.' >&2; exit 1 ;;
esac

exec 9>"$state/repair.lock"
flock -n 9 || exit 0

# Přípravu dat i obnovu origin/main provádí samostatný důvěryhodný krok.
day=$(TZ=Europe/Prague date +%F)
batch="$state/$day"
worktree="$batch/checkout"
if [[ -f "$batch/complete" ]]; then
  printf '%s\n' 'Dnešní dávka už byla připravena ke kontrole.'
  exit 0
fi
if "$resume"; then
  if [[ ! -d "$worktree" || ! -f "$batch/queue.json" ]]; then
    printf '%s\n' 'Pro dnešek chybí rozpracovaná kopie nebo její soukromá fronta.' >&2
    exit 1
  fi
elif [[ -e "$worktree" ]]; then
  printf '%s\n' 'Dnešní dávka není dokončena. Po kontrole pokračujte pomocí --resume.' >&2
  exit 1
else
  inbox=${CAD_FEEDBACK_QUEUE_FILE:-${CREDENTIALS_DIRECTORY:-$state}/queue.json}
  count=$(node -e 'const fs = require("node:fs"); const q = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); if (q.schema !== 1 || !Array.isArray(q.reports) || q.reports.length > 100) process.exit(1); console.log(q.reports.length)' "$inbox")
  if [[ "$count" == 0 ]]; then exit 0; fi
  mkdir -p -- "$batch"
  cp -- "$inbox" "$batch/queue.json"
  git -C "$repo" worktree add -b "repair/cad-feedback-$day" "$worktree" refs/remotes/origin/main
fi

summary=$(mktemp "$batch/assistant-summary.XXXXXX")
if ! (
  # Databázové a publikační přihlašovací údaje patří mimo proces asistenta.
  unset CAD_FEEDBACK_SUPABASE_KEY CAD_FEEDBACK_PGSERVICE CAD_FEEDBACK_PROJECT_REF
  unset PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGHOST PGPORT PGUSER PGDATABASE PGOPTIONS
  unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_SERVICE_ROLE_KEY
  unset GH_TOKEN GITHUB_TOKEN GIT_ASKPASS SSH_ASKPASS SSH_AUTH_SOCK
  export CAD_FEEDBACK_QUEUE_FILE="$batch/queue.json"
  cd -- "$worktree"
  case "$assistant" in
    codex) codex -a never exec --sandbox workspace-write -c 'sandbox_workspace_write.network_access=false' --output-last-message "$summary" - >/dev/null 2>&1 ;;
    claude) claude -p --permission-mode acceptEdits --tools 'Read,Glob,Grep,Edit,Write' > "$summary" 2>/dev/null ;;
  esac
) < "$scripts/../docs/cad-report-repair-task.md"; then
  printf '%s\n' 'Asistent skončil s chybou. Pracovní kopie zůstala k ověření.' >&2
  exit 1
fi

touch -- "$batch/complete"
printf '%s\n' 'Denní dávka je připravena ke kontrole v oddělené pracovní kopii.'
