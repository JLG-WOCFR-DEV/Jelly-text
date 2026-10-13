#!/bin/zsh
set -eu

repo='/Volumes/Dev/Code/Jelly-text'
prior_job='tmp_7b718c08'
handoff="$repo/docs/grok/relais-2026-09-27-ux-avance.md"
state="$repo/docs/grok/file-ux-avance-2026-09-27.log"

print -- "En attente de U1–U3 : $prior_job" | tee -a "$state"
if portly wait "$prior_job"; then
  print -- 'Processus U1–U3 terminé avec succès ; démarrage de la suite autorisée.' | tee -a "$state"
else
  result=$?
  print -- "Suite non lancée : le processus précédent a terminé avec le code $result. Lire son retour avant toute reprise." | tee -a "$state"
  exit "$result"
fi

cd "$repo"
[[ "$(git branch --show-current)" == 'codex/grok-g10-a11y' ]] || {
  print -- 'Suite non lancée : branche modifiée, relire le contexte.' | tee -a "$state"
  exit 2
}
[[ -s "$handoff" ]]

next_job="$(portly temp '/Users/legoussejerome/.grok/bin/grok --cwd /Volumes/Dev/Code/Jelly-text --no-subagents --resume 01a0db29-5be2-7003-8d91-e979ea6df585 --prompt-file /Volumes/Dev/Code/Jelly-text/docs/grok/relais-2026-09-27-ux-avance.md' --name jelly-grok-ux-avance --path "$repo" --timeout 90m)"
print -- "Suite démarrée : $next_job" | tee -a "$state"
portly wait "$next_job"
