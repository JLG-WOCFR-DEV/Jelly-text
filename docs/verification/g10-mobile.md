# G10 — Mobile et accessibilité UI

Date : 11 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement.

Menu : contrat Toolcraft Menu de Blob Studio (Root / Trigger / Popup / Item / hint / Escape / focus) en HTML natif. **Pas de DialKit npm, pas de React, pas de Base UI, pas de `motion`.**

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests a11y + shell + toolbar | `tmp_14a752d1` · `scripts/verify-ui-a11y.ts` (+ shell 37, toolbar 35) | 0 · 36 assertions a11y |
| Suite `npm run check` | `tmp_9c477014` | 0 · 22 programmes, tsc, Vite |
| Recheck tests + `tsc --noEmit` | `tmp_420b5d4c` | 0 |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-a11y.html` (`createMockApp`). Chromium embarqué Cursor, CDP `Emulation.setDeviceMetricsOverride`. Un `resize` (ou `matchMedia` change) est requis après un override CDP : sans cela `innerWidth` change mais le layout JS reste figé.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| 1280×720, chargement | Panneau fermé, pas d’autofocus saisie | `layout=side`, capture sans `autofocus`, `activeElement=BODY` |
| Desktop, Réglages | Panneau latéral, onglets icônes | Boîte 380×696 à x=888, `--panel-width: 404px`, onglets 46 px, Fermer focalisé |
| Pointeurs desktop | Canvas hors chrome | `(200,300)` → `#viewport` ; `(980,200)` → recette ; dock → reset |
| Escape desktop | Ferme, focus Réglages | `panel=null`, `active=settings` |
| 390×844 | Feuille + menu Toolcraft | `layout=sheet`, nav `hidden`, trigger « Matière » 44 px, `--panel-height: 439px` |
| Menu | `role=menu`, items, current | Matière current+focus ; Lumière commute la section ; trigger « Lumière » |
| Escape menu | Ferme le menu, garde la feuille | `popup.hidden`, `panel=light`, focus `tc-menu-trigger` |
| Pointeurs feuille | Canvas au-dessus | `(200,80)` → `#viewport` ; `(200,500)` → preset lumière |
| 768×1024 | Feuille, pas colonne | `layout=sheet`, `--panel-width: 0px` |
| Mouvement réduit | Pas d’animation forcée | `animation/transition: none` |
| Désactivé expliqué | Title non vide | Laboratoire : « Indisponible dans cet état ou ce moteur. » ; Annuler : « Rien à annuler » |
| Saisie mobile | 16 px, pas d’autofocus | `font-size: 16px` à 390/768 |

Actions principales (saisie, couleurs, pause, cadrage, undo, réglages, reset) restent dans le dock.

## Fichiers

- `src/ui/menu.ts`, `src/ui/shell.ts`, `src/ui/toolbar.ts`, `src/style.css`
- `scripts/verify-ui-a11y.ts`, `scripts/verify-ui-a11y.html`, `scripts/verify-ui-shell-dom.ts`, `scripts/verify-ui-toolbar.ts`
- `package.json`
- `docs/verification/g10-mobile.md`

## Limites

- Tactile appareil réel et `env(safe-area-inset-*)` matériel : non exercés (viewport CDP ≠ téléphone).
- Capture PNG du pane Cursor restait au format fenêtre 1280 pendant l’émulation 390 ; la preuve visuelle téléphone est l’arbre a11y + `getBoundingClientRect`.
- `reportOcclusion` toujours non branché dans `src/runtime.ts` ; le shell publie `--chrome-height`, `--panel-width`, `--panel-height`, `--keyboard-inset`.
- Clavier virtuel : `--keyboard-inset` depuis `visualViewport` (test Node 344 px). Pas de clavier OS dans ce navigateur.
- Zoom 200 % : DPR 2 via CDP ; pas de zoom page utilisateur.
