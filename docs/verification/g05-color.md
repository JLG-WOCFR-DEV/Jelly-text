# G05 — Couleurs, icônes et chrome

Date : 8 septembre 2026. Branche : `codex/grok-g05-color`. Runtime visé : façade `src/app/index.ts` uniquement.

DialKit / Toolcraft ne sont pas branchés : ce sont des stacks React. Grok interdit un nouveau framework. Le chrome reprend leur modèle (barre flottante compacte, icônes, dossiers séparés) en vanilla.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests couleur | `tmp_58754b9e` · `scripts/verify-ui-color.ts` | 0 · 10 assertions |
| Toolbar / shell / recettes | idem | 34 / 37 / 56 |
| Suite `npm run check` | `tmp_441af428` | 0 · 17 programmes, tsc, Vite |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Régression des gestes

La barre pleine largeur (`pointer-events: auto`) mangeait le bas du canvas. Le viewport est maintenant plein écran ; le dock est une pastille flottante. Les lettres restent attrapables autour de la barre.

`#status` plein écran pendant l’init WebGPU reste bloquant tant que le runtime n’appelle pas `onStage("")` — hors UI Grok (`src/runtime.ts`).

## Recette navigateur

Harnais mock (`createMockApp`). GPU réel non vérifié.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Sans sélection | Couleur des prochains objets | aria-label + pastille lime |
| Un objet | setColor, sélection conservée | Fraise, `presentation.selection` intacte |
| Mixte | Plusieurs couleurs | aucune pastille cochée |
| Export / Debug | Panneaux séparés | onglets Export et Debug |
| Canvas | Pointeur hors dock | `elementFromPoint` centre et coin bas-gauche → `#viewport` ; dock 490 px / 1280, `inset: 0` |

## Fichiers

- `src/ui/color-picker.ts`, `src/ui/toolbar.ts`, `src/ui/controls.ts`, `src/ui/shell.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-color.ts`, `scripts/verify-ui-toolbar.ts`, `package.json`
- `docs/verification/g05-color.md`

## Limites

- Pas de DialKit/Toolcraft npm (React).
- Gestes jelly GPU réels : non vérifiés si WebGPU bloque.
- Lumière encore dans le chrome jusqu’à G06.
