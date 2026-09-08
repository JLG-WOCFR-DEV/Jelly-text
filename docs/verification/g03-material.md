# G03 — Panneau Matière / Fusion

Date : 8 septembre 2026. Branche : `codex/grok-g03-material`. Runtime visé : façade `src/app/index.ts` uniquement.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests matière (`createMockApp`) | `tmp_821737c0` / `tmp_e5ce34db` · `node --experimental-strip-types scripts/verify-ui-material.ts` | 0 · 15 assertions |
| Suite `npm run check` | `tmp_4b315336` | 0 · 15 programmes, tsc, Vite |

Serveur de développement réutilisé : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-toolbar.html` (`createMockApp`). Runtime GPU réel non vérifié (init WebGPU bloquée).

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Cible sans sélection | Prochains objets | `Réglages des prochains objets` |
| Souplesse, dix previews, un commit | Une entrée d’historique | `defaults.softness === 0.22`, `undoLabel` « Modifier souplesse » |
| Fusion | `setFusionMode` | `off` depuis le sélecteur |
| Mixed / cancel / Apply / busy | Voir tests Node | 15 assertions |

## Fichiers du lot

- `src/ui/slider.ts`, `src/ui/material-panel.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-material.ts`, `package.json`
- `docs/verification/g03-material.md`

## Limites restantes

- Recettes restent dans `chrome.ts` jusqu’à G04.
- Glisser tactile réel et refus runtime GPU : non vérifiés.
- Lumière conserve ses propres sliders jusqu’à G06.
