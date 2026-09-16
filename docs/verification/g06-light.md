# G06 — Lumière et sol

Date : 9 septembre 2026. Branche : `codex/grok-g06-light`. Runtime visé : façade `src/app/index.ts` uniquement.

Aucun `THREE.Light` dans le panneau. Moteur et qualité restent dans le chrome jusqu’à G07.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests lumière (`createMockApp`) | `tmp_04c8f629` · `scripts/verify-ui-light.ts` | 0 · 34 assertions |
| Suite `npm run check` | `tmp_c3b11b25` puis `tmp_7262b64f` | 0 · 18 programmes, tsc, Vite |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-light.html` (`createMockApp`, panneau Lumière ouvert). Caustiques GPU réelles non vérifiées (init WebGPU bloquée).

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Studio bleu par défaut | Preset `soft` du registre | Statut Studio bleu, cartes latérale/contre-jour décochées |
| Lumière latérale / Contre-jour | `setLight({preset})` | Latérale 70/25/1.15 ; contre-jour 180/40/1.1 |
| Glisser l’intensité | Une transaction, `preset: custom` | Dix previews → 2.1 custom, un undo, lettres et caméra intactes |
| Rétablir l’éclairage | Dernier preset nommé seulement | Retour Contre-jour 1.10, sol Bois inchangé |
| Sol Bois | `setFloor` | Menu Bois, lumière intacte |
| Outil de scène | Le panneau suit `document.light` | Azimut 12 après `setLight` externe (test Node) |
| Lampe dans la scène | Absente en v1 | Aucun libellé correspondant |

## Fichiers

- `src/ui/light-panel.ts`, `src/ui/chrome.ts`, `src/ui/slider.ts`, `src/style.css`
- `scripts/verify-ui-light.ts`, `scripts/verify-ui-light.html`
- `package.json`
- `docs/verification/g06-light.md`

## Limites

- Caustiques et lampes GPU réelles : non vérifiées.
- Moteur / qualité encore dans l’onglet Lumière jusqu’à G07.
