#!/bin/zsh
set -euo pipefail

repo='/Volumes/Dev/Code/Jelly-text'
handoff="$repo/docs/grok/relais-2026-09-25-personnage.md"
grok_cli="$HOME/.grok/bin/grok"

case "${1:---preview}" in
  --preview)
    cat "$handoff"
    exit 0
    ;;
  --execute)
    # Invoke this option only after the owner approves this exact handoff.
    ;;
  *)
    print -u2 -- 'Usage: zsh docs/grok/lancer-personnage-2026-09-25.sh [--preview|--execute]'
    exit 2
    ;;
esac

[[ -x "$grok_cli" ]] || { print -u2 -- "Grok CLI absent : $grok_cli"; exit 1; }
[[ -s "$handoff" ]] || { print -u2 -- 'Passation absente ou vide.'; exit 1; }
cd "$repo"
[[ "$(git rev-parse --show-toplevel)" == "$repo" ]] || { print -u2 -- 'Dépôt inattendu.'; exit 1; }
[[ "$(git branch --show-current)" == 'codex/grok-g10-a11y' ]] || {
  print -u2 -- 'La branche a changé depuis la préparation. Relire la passation avant de lancer ; aucune branche ne sera changée automatiquement.'
  exit 1
}
git status --short
print -- 'Transmission du plan validé au vrai Grok CLI. Checkout courant, aucun worktree, aucun sous-agent.'
# Keep the configured model and ordinary approval policy. No bypassPermissions,
# always-approve, restore-code, continue or worktree flag.
exec "$grok_cli" --cwd "$repo" --no-subagents --verbatim "$(cat "$handoff")"
