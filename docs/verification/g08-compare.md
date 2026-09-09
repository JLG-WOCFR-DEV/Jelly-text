# G08 — Comparaison A/B

Date : 9 septembre 2026. Branche : `codex/grok-g08-compare`. Runtime visé : façade `src/app/index.ts` uniquement.

Les captures du harnais sont des PNG de fixture 1×1, pas un rendu GPU. Une comparaison réelle (hybride + laboratoire, 30 s par passage) n’est pas lancée ici.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests comparaison (fixtures validées) | `tmp_fbd46fcd` puis `tmp_39049f27` · `scripts/verify-ui-compare.ts` | 0 · 29 assertions |
| Suite `npm run check` | `tmp_1c9d61a0` | 0 · 20 programmes, tsc, Vite |
| Recheck tests + `tsc --noEmit` après statut immédiat | `tmp_39049f27` | 0 |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-compare.html` (mock avec `compare`, Debug ouvert). App réelle : onglet Debug, sans lancer la mesure GPU.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Sans `compare` | Prêt, bouton off | Mock hybride · test Node |
| Parcours A/B | Préparation A → Mesure A → Préparation B → Mesure B | Chaîne `noteProgress` du runtime · test Node |
| Annulation | `cancelOperation` immédiat | Statut Annulé, sans attendre la mesure · test Node |
| Rapport complet | Statut Résultats, images côte à côte, médiane/p95, GPU indisponible, pas de gagnant | Harnais : « Résultats », 16,7 ms / 20,0 ms, GPU Indisponible, 2 captures fixture |
| Capture manquante | Incomplet explicite | « Capture indisponible » · test Node |
| Payload inconnu | Pas d’invention | Rapport incompatible · test Node |
| 4 objets | Limite, scène intacte | Start disabled, 4 objets · test Node |
| App réelle | Comparer offert, Annuler au repos | Debug · Prêt · 1 objet · Comparer actif, Annuler disabled |

## Fichiers

- `src/ui/comparison-panel.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-compare.ts`, `scripts/verify-ui-compare.html`
- `package.json`
- `docs/verification/g08-compare.md`

## Limites

- Comparaison GPU réelle non exécutée (durée ~1 min, fige scène/caméra/qualité).
- Progression lue depuis le texte publié par le runtime (`Hybride · measuring · 1/2 · 40 %`), sans inventer de FPS.
- La table peut déborder : défilement horizontal, pas de moyenne ni de classement.
