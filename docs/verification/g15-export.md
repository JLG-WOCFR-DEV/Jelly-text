# G15 — Export image

Date : 19 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement. Recette live WebGPU après G14. Le bloc inline quitte `chrome.ts` pour `src/ui/image-export-dialog.ts`.

Le PNG vient de `exportImage`, pas d’une capture du DOM. Un téléchargement lancé n’est pas annoncé comme un fichier déjà sur le disque.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests UI export | `tmp_75628264` · `scripts/verify-ui-export.ts` | 0 · 38 assertions |
| Suite `npm run check` | `tmp_432e0534` | 0 · tsc, Vite, `verify-dist` |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy (réutilisé). Chrome réel, WebGPU réel.

## Recette navigateur

Réglages → Export → Export image. Captures : `.impeccable/review/g15-export-settings.png`, `g15-export-preview.png`. Recette live : job `tmp_b7de913d`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Réglages 1:1 1080 | Cadre prévu, pas de fond transparent | « Cadre prévu : 1080 × 1080 px » · 0 case à cocher |
| Export 1080 1:1 | PNG non vide, dimensions exactes, nom | 1080×1080 · `jelly-1080.png` · aperçu JELLY sur bois |
| Ratio 16:9 | 1080 × 608 | Cadre prévu puis PNG 1080×608 · `jelly-1080.png` |
| 2160 1:1 | 2160 × 2160 | 2160×2160 · `jelly-2160.png` |
| Annulation | `cancelOperation` pendant l’export | Live trop rapide (export 2160 terminé avant le clic) · CPU : phase `cancelled` |
| Erreur de ressources | Message moteur, scène intacte | CPU : « budget de capture du périphérique » |
| Réglages de scène | Inchangés après export | CPU : document JSON identique |

## Fichiers

- `src/ui/image-export-dialog.ts` (créé)
- `src/ui/chrome.ts` (branchement Export)
- `src/style.css`
- `scripts/verify-ui-export.ts` (créé)
- `package.json` (`verify-ui-export`)

## Limites

- Annulation live : l’export 2160 a fini avant le clic Annuler. Couvert CPU.
- Erreur de ressources : CPU uniquement (budget GPU non forcé ici).
- Le nom de fichier reste `jelly-{size}.png` : le ratio n’y figure pas (contrat runtime).
- Recette tactile et zoom 200 % : G10.
