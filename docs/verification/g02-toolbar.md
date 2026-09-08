# G02 — Barre principale

Date : 8 septembre 2026. Branche : `codex/grok-g02-toolbar`. Runtime visé : façade `src/app/index.ts` uniquement.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests toolbar (`createMockApp`) | `tmp_6da86c87` / `tmp_9ca6969e` · `node --experimental-strip-types scripts/verify-ui-toolbar.ts` | 0 · 33 assertions |
| Tests shell (régression G01) | `tmp_11472b7c` | 0 · 37 assertions |
| TypeScript | `tmp_9ca6969e` · `npx tsc --noEmit` | 0 |
| Suite `npm run check` | `tmp_3c1e8410` | 0 · 14 programmes, tsc, Vite |

Serveur de développement réutilisé : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Navigateur : Chromium embarqué Cursor, harnais `scripts/verify-ui-toolbar.html` monté avec `createMockApp()`. Le runtime réel (`/`) reste bloqué sur l’init WebGPU dans ce navigateur ; **les captures ne sont pas un rendu jelly GPU**.

| Scénario | Attendu | Observé | Capture |
| --- | --- | --- | --- |
| Pause / Reprise | Libellé suit `simulation.paused` | Pause → Reprendre (`aria-pressed=true`) puis Pause | `artifacts/verification/g02/paused.png` |
| Clic bouton ≠ lettre | Aucun `addText` | Objets inchangés au clic Pause / Tout cadrer / Fraise | — |
| Saisie Aa | `consumeTextInput` existant | `JELLY` inséré, champ vidé | — |
| Tout cadrer | `frameAll` | Commande acceptée, scène intacte | — |
| Reset puis Annuler | Reset annulable tout de suite | Texte vide, `initial-blob`, `canUndo`, libellé « Réinitialiser » ; undo restaure `JELLY` | — |
| Raccourcis champ | Backspace, Cmd/Ctrl+A, Cmd/Ctrl+Z restent dans Aa | `defaultPrevented=false`, objets et texte inchangés, capture conserve `AB` | — |
| Busy | Commandes scène off ; Réglages on | pause/cadrage/reset/capture disabled ; settings enabled ; panneau reste ouvert | — |
| Canvas après boutons | Viewport reçoit le pointeur | `elementFromPoint(200,300)` → `#viewport`, `data-hit=1` après Pause, Reset, Fermer | `artifacts/verification/g02/open-settings.png` |
| Réglages | `openPanel` depuis la barre | Panneau Matière, `aria-expanded=true`, Fermer prend le focus ; Fermer rend le focus à Réglages | idem |

## Fichiers du lot

- `src/ui/toolbar.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-toolbar.ts`, `scripts/verify-ui-toolbar.html`, `scripts/verify-ui-shell-dom.ts` (`deleteProperty` dataset + `metaKey` pour les tests)
- `package.json` (ajout du script de test)
- `docs/verification/g02-toolbar.md`

## Limites restantes

- Captures runtime réel (gelée GPU) : non vérifiées (init WebGPU bloquée dans ce navigateur).
- Drag scène réel : hors UI Grok (`src/input.ts`) ; recette faite sur harnais mock.
- Pastilles couleur restent sur la barre jusqu’à G05.
