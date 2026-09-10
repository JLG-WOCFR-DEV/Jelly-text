# G09 — Scènes de démonstration

Date : 10 septembre 2026. Branche : `codex/grok-g09-scenes`. Runtime visé : façade `src/app/index.ts` uniquement.

Les documents chargés viennent de `sceneForUI` / `UI_SCENES` (conversion Codex des fixtures de diagnostic). Aucun paramètre physique n’est inventé dans le panneau. Aucune vignette PNG Codex n’était fournie : aperçus typographiques des lettres et couleurs du document v1, sans `<img>`.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests scènes (`createMockApp` / laboratoire mock) | `tmp_ce7e70bf` · `scripts/verify-ui-scenes.ts` | 0 · 48 assertions |
| Suite `npm run check` | `tmp_13ec45f7` | 0 · 21 programmes, tsc, Vite |
| Recheck tests + `tsc --noEmit` | `tmp_f9f3f908` | 0 |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-scenes.html` (mock, panneau Scènes ouvert). App réelle : chargement `OO` observé (2 objets, carte courante), puis interruption GPU > 500 ms avec reprise sur 1 objet.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Catalogue | Lisibilité, fusion lente, étirement, deux couleurs, lumière, labo | Six intentions + charge Codex |
| Charger OO | Document v1 identique à la fixture | Harnais : composition actuelle OO, 2 objets, carte courante |
| Annuler | Composition précédente | Harnais : 1 objet, carte OO décochée |
| Réinitialiser | Scène chargée | Test Node après `addText` |
| Fixture invalide | Refus, scène intacte | `invalid-value` |
| Laboratoire, 10 lettres | Non proposée, scène non tronquée | Carte Charge disabled |
| GEL en labo | Charge la démo 3 objets | Test Node |
| App réelle OO | Lettres OO | Compteur 2 objets puis watchdog pause > 500 ms |

## Fichiers

- `src/ui/scene-picker.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-scenes.ts`, `scripts/verify-ui-scenes.html`
- `package.json`
- `docs/verification/g09-scenes.md`

## Limites

- Vignettes photoréalistes Codex : absentes ; aperçu lettres/couleurs du document.
- Chargement GPU réel de OO : hitch > 500 ms, simulation mise en pause par le runtime. La correspondance documentaire est vérifiée ; le cadrage visuel des deux O n’est pas une capture stable.
