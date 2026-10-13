#!/bin/zsh
set -euo pipefail
export PATH="$HOME/.grok/bin:$PATH"
cd /Volumes/Dev/Code/Jelly-text
echo "Jelly Text → Grok CLI · G14 (hors Cursor)"
git status -sb
portly status || true
PROMPT="$(sed -n '/^## Prompt prêt à utiliser$/,/^## Économie de contexte$/p' docs/grok/relais-2026-09-19-g14.md | sed '1d;$d')"
exec grok --cwd /Volumes/Dev/Code/Jelly-text --no-subagents --verbatim "$PROMPT"
