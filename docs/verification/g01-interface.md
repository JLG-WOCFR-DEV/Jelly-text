# G01 — Structure de l’interface

Date : 8 septembre 2026. Branche : `codex/grok-g01-interface`. Runtime visé : façade `src/app/index.ts` uniquement.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests shell (`createMockApp`) | `tmp_906fa854` · `node --experimental-strip-types scripts/verify-ui-shell.ts` | 0 · 37 assertions |
| TypeScript | `tmp_66b14ad9` · `npx tsc --noEmit` | 0 |
| Suite `npm run check` | `tmp_f86c2c6e` | 0 · 13 programmes, tsc, Vite |

Serveur de développement réutilisé : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Navigateur : Chromium embarqué Cursor (Electron 42 / Chrome 148), viewport 1280×720, DPR 1.

Le runtime réel (`/`) reste bloqué sur « Initialisation WebGPU… » dans ce navigateur : `navigator.gpu.requestAdapter()` réussit (Apple / metal-3) mais `THREE.WebGPURenderer.init()` ne termine pas. **Les captures ci-dessous ne sont pas un rendu jelly réel.** Elles viennent du harnais `scripts/verify-ui-shell.html` monté avec `createMockApp()` et un callback `reportOcclusion` de test.

| Scénario | Attendu | Observé | Capture |
| --- | --- | --- | --- |
| Départ | Aucun panneau ouvert | `presentation.panel === null`, panneau `hidden`+`inert`, `display:none`, Réglages `collapsed` | `artifacts/verification/g01/closed.png` |
| Ouvrir Matière | Un panneau, focus Fermer | Panneau visible, contenu Matière seul, Fermer `focused` | `artifacts/verification/g01/open.png` |
| Matière puis Lumière | Un seul contenu visible | `visible: [panel-light]`, révision document inchangée | — |
| Tabulation panneau fermé | Contrôles du panneau absents | 0 contrôle tabbable dans le panneau | — |
| Entrée / Espace | Activation native des boutons | Clic onglet Lumière ; Fermer reçoit le focus à l’ouverture (`type=button`) | — |
| Clic autour du panneau | Canvas reçoit le pointeur | `elementFromPoint(200,300)` → `#viewport` ; `(980,200)` → `SELECT` du panneau | — |
| Escape | Ferme, conserve la sélection | `panel === null`, sélection `initial-blob` | — |
| Erreur | Zone de statut commune | `data-status=error`, `aria-live=assertive`, texte visible au-dessus de la barre | `artifacts/verification/g01/error.png` |
| Démonter / remonter | Pas de second abonnement | Après `dispose`, plus d’occlusion ; remount relit `presentation` | — |

Le shell overlay a `pointer-events: none` ; dock et panneau ont `pointer-events: auto`. `openPanel` ne change ni la sélection ni `revision`.

## Demande Codex — `reportOcclusion`

Le runtime actuel appelle `mountChrome(chromeRoot, app, { onGpuCheck, onDiagnosticExport })` **sans** `reportOcclusion`. Le shell ne déplace pas la caméra et n’importe ni Three ni `src/runtime.ts`.

Callback demandé, à passer depuis `src/runtime.ts` :

```ts
reportOcclusion(rects: readonly { id: string; x: number; y: number; width: number; height: number }[])
```

Rectangles en CSS viewport des surfaces **visibles** (`toolbar` = dock barre+statut, `panel` si ouvert). Appelé au montage, à l’ouverture/fermeture, au redimensionnement. Sans ce callback le shell :

- pose `data-occlusion="missing"` sur la racine ;
- continue de publier `--chrome-height`, `--panel-width`, `--panel-height` pour l’`#viewport` existant.

Ne pas inventer un cadrage dans l’UI.

## Fichiers du lot

- `src/ui/shell.ts`, `src/ui/controls.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-shell.ts`, `scripts/verify-ui-shell-dom.ts`, `scripts/verify-ui-shell.html`
- `package.json` (ajout du script de test)
- `artifacts/verification/g01/*.png`, `docs/verification/g01-interface.md`

## Limites restantes

- Captures runtime réel (gelée GPU) : non vérifiées dans ce navigateur (init WebGPU bloquée).
- Zoom 200 %, tactile appareil réel, safe-area : hors G01 (G10).
- `reportOcclusion` non branché côté Codex ; le cadrage caméra n’est pas consommé.
- Les lots G02–G18 restent dans le chrome de référence.
