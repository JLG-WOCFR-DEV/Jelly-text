# G04 — Recettes

Date : 8 septembre 2026. Branche : `codex/grok-g04-recipes`. Runtime visé : façade `src/app/index.ts` uniquement.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests recettes (`createMockApp` + laboratoire mock) | `tmp_adb5d1b9` · `node --experimental-strip-types scripts/verify-ui-recipes.ts` | 0 · 56 assertions |
| Suite `npm run check` | `tmp_3574b77b` | 0 · 16 programmes, tsc, Vite |

Serveur de développement réutilisé : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-recipes.html` (`createMockApp`, panneau Matière ouvert). Runtime GPU réel non vérifié (init WebGPU bloquée). Aucune vignette Codex photoréaliste n’était fournie : aperçus neutres CSS, sans `<img>`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Gelée par défaut | Carte cochée, statut Gelée | `aria-checked` Gelée, sliders 0.6 / 0.55 / 0.35 |
| Bonbon, Slime, Sirop | `applyRecipe`, libellé + description du registre | Statuts Bonbon / Slime / Sirop ; sliders 0.18, 0.82, 0.98 ; géométrie 1 / 0.022 inchangée |
| Fraise après Bonbon | Couleur ≠ custom | Fraise cochée, Bonbon toujours coché, souplesse 0.18 |
| Paramètre puis rétablir | Personnalisé, puis ID nommé | Statut Personnalisé, cartes décochées ; restore → Sirop, souplesse 0.98, caméra identique |
| Sélection mixte | Plusieurs matières | Aucune carte cochée, restore disabled |
| Laboratoire mock | Restart explicite, recettes incompatibles off | Bonbon/Slime disabled ; Sirop en brouillon jusqu’à « Repartir avec cette recette » |

## Fichiers du lot

- `src/ui/recipe-picker.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-recipes.ts`, `scripts/verify-ui-recipes.html`
- `package.json`
- `docs/verification/g04-recipes.md`

## Limites restantes

- Captures runtime réel (gelée GPU) : non vérifiées.
- Vignettes de recettes réelles : absentes du dépôt ; aperçu neutre jusqu’à fourniture Codex.
- Couleurs restent sur la barre jusqu’à G05. Lumière jusqu’à G06.
