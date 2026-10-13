# G14 — Bibliothèque locale

Date : 19 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement. Recette live IndexedDB après G13. La liste inline quitte `chrome.ts` pour `src/ui/library-panel.ts`.

La liste se charge à l’ouverture du Studio. Une suppression bibliothèque n’envoie pas `deleteSelection`. Les jetons d’annulation restent dans la session du service.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests UI bibliothèque | `tmp_d21e48b4` · `scripts/verify-ui-library.ts` | 0 · 60 assertions |
| Suite `npm run check` | `tmp_c0de0afd` | 0 · tsc, Vite, `verify-dist` |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy (réutilisé). Chrome réel, WebGPU réel, IndexedDB réel (profil Playwright éphémère).

## Recette navigateur

Réglages → Studio → Bibliothèque locale. Captures : `.impeccable/review/g14-library-empty.png`, `g14-library-list.png`, `g14-library-undo.png`. Recette live : job `tmp_51323a54`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Vide | Action explicite pour sauvegarder | « Aucune composition enregistrée. » + « Enregistrer cette composition » |
| Enregistrer depuis le vide | Copie locale, liste à 1 | save « Composition enregistrée… » · liste « 1 composition » |
| Mêmes noms | IDs distincts, deux lignes | Deux « Été à Lorient » (plus la copie JELLY du vide) · « 3 compositions » |
| Filtre | Insensible à la casse ; aucun résultat expliqué | `zzzz` → 0 ligne + nomatch ; `été` → 2 lignes |
| Vignette absente | Placeholder, ouverture possible | 3 placeholders ; ouvrir → « Composition ouverte. » |
| Ouvrir une copie | `loadScene`, scène remplacée | Statut ouverte ; texte live encore `JELLY` |
| Renommer | Nom d’entrée, scène live intacte | « Autre scène » dans la liste |
| Dupliquer | Nouvel ID, canvas inchangé | 3 → 4 lignes ; texte live `JELLY` |
| Supprimer | recoveryId, pas d’objets canvas ôtés | 4 → 3 ; undo visible ; texte live `JELLY` |
| Annuler la suppression | Restaure l’ID | Retour à 4 lignes |
| Rechargement | Scènes persistent, jetons non | 3 lignes après reload ; 0 bouton Annuler |
| 20 éléments | Tri service, filtre local | CPU : 20 lignes, plus récente en tête, filtre `scène 0` → 9 |
| Scène corrompue | Avertissement isolé | CPU : 3 saines + warning `corrupt` |
| Démontage | ObjectURL révoqués | CPU : toutes les URLs créées révoquées |

## Fichiers

- `src/ui/library-panel.ts` (créé)
- `src/ui/chrome.ts` (branchement Studio, instance `SceneLibrary` partagée avec G13)
- `src/style.css`
- `scripts/verify-ui-library.ts` (créé)
- `package.json` (`verify-ui-library`)

## Limites

- Vignettes PNG réelles : non produites par la sauvegarde actuelle (`thumbnail` absent) ; le placeholder est le chemin live.
- Scène corrompue et 20 éléments : CPU uniquement (IndexedDB de recette saine).
- Quota / stockage indisponible : G13, pas rejoués ici.
- Recette tactile et zoom 200 % : G10.
- Le libellé moteur reste `hybrid` tel que fourni par le service.
