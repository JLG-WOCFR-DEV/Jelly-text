# G17 — Aide, saisie unique, cadrage

Date : 11 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime réel : `src/runtime.ts` + façade `src/app/index.ts`.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Suite `npm run check` | `tmp_6a7e3cf4` | 0 · 25 programmes, tsc, Vite |
| Recette navigateur | `Jelly Text/dev` · http://127.0.0.1:5273 · healthy | Chromium embarqué Cursor |

## Recette navigateur

Navigateur : Chromium embarqué Cursor. Premier lancement : `localStorage` `jelly-text-help-dismissed` vidé puis reload.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Accueil | Mot JELLY + goutte, 6 jetons | 6 jetons, lettres visibles au-dessus du dock |
| Aide premier lancement | Carte `role=note`, pas de dialogue | Carte « Premiers gestes », Compris focalisé (desktop) |
| Compris | Ferme et mémorise | Carte `hidden`, Aide reste dans la barre |
| Aide | Réouvre la même carte | Compris revient, Laboratoire listé (moteur volumétrique annoncé) |
| Échap | Ferme l’aide | Carte `hidden` + `inert` |
| Saisie Écrire | Une lettre par touche | `input` sur le champ : +1 X. Le `browser_type` lent du harnais envoie aussi un keydown scène et double (outil, pas le clavier réel) |
| Clavier scène | Une lettre hors champ | keydown sur `window` après blur : +1 Q |
| Cadrage accueil | Mot entier visible | JELLY cadré, pas de lettre coupée |
| `addText` / `addBlob` | `frameAll` | Tests Node : caméra écrite. `loadScene` / `reset` ne recadrent pas |
| Mobile 390×844 | Feuille, pas d’autofocus aide | `layout=sheet`, Aide rouverte sans focus Compris |

## Fichiers

- `src/ui/help.ts`, `src/ui/chrome.ts`, `src/style.css`
- `src/input.ts`, `src/runtime.ts`, `src/app/controller.ts`, `src/app/scene.ts`
- `scripts/verify-ui-help.ts`, `scripts/verify-input.ts`, `scripts/verify-app.ts`
- `package.json` (`verify-ui-help`)

## Limites

- Hitch > 500 ms toujours possible au boot (pause simulation) : hors trio.
- `reportOcclusion` toujours non branché.
- Cadrage auto après une lettre ajoutée à droite de JELLY : le mesh GPU peut laguer d’une frame ; « Tout cadrer » reste disponible.
- `browser_type` lent n’est pas une recette clavier réelle.
