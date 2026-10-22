#!/bin/bash
# Retry the Portly transport, never a failing test. Recover a job whose reply was lost.
set -u
command_text="$1"
job_name="$2"
task_path=/Volumes/Dev/Code/Jelly-text-codex-017
mkdir -p "$task_path/artifacts/village-portly"
status_file="$task_path/artifacts/village-portly/$job_name-status.json"
wait_file="$task_path/artifacts/village-portly/$job_name-wait.log"
job_id=""
for attempt in {1..10}; do
  if [ -z "$job_id" ]; then
    if portly status --json > "$status_file"; then
      job_id="$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); a=[s for s in d.get("temporaryServers",[]) if s.get("name")==sys.argv[2] and s.get("directory")==sys.argv[3]]; a.sort(key=lambda s:s.get("startedAt","")); print(a[-1]["id"] if a else "")' "$status_file" "$job_name" "$task_path")"
      if [ -z "$job_id" ]; then
        job_id="$(portly temp "$command_text" --name "$job_name" --path "$task_path" --timeout 30m)" || job_id=""
      fi
    fi
  fi
  if [[ "$job_id" =~ ^tmp_[0-9a-f]+$ ]]; then
    portly wait "$job_id" > "$wait_file" 2>&1
    result=$?
    if ! rg -q 'Cannot reach Portly|Portly is not running and could not be launched' "$wait_file"; then
      cat "$wait_file"
      exit "$result"
    fi
    cat "$wait_file"
  fi
  if [ "$attempt" -lt 10 ]; then
    printf 'Portly indisponible, tentative %s/10 ; nouvelle tentative dans 30 s.\n' "$attempt"
    sleep 30
  fi
done
printf 'Portly reste inaccessible après dix tentatives.\n' >&2
exit 1
