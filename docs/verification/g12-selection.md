# G12 — Sélection et historique

Date : 19 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement. Recette live rejouée après les corrections moteur du [19 septembre](fondations-2026-09-19.md). Aucune modification UI : le composant existant a suffi.

Dupliquer, supprimer, recentrer, aligner, Annuler et Rétablir restent dans `src/ui/selection-actions.ts`. Les libellés suivent `history.undoLabel` / `redoLabel`. L’historique reste éteint pendant une transaction, si `capabilities.history` est faux, et pendant Explorer (Annuler/Rétablir disabled, titre conservé).

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests UI sélection | `tmp_6f1e082b` · `scripts/verify-ui-selection.ts` | 0 · 39 assertions |
| Suite `npm run check` | non relancée | aucun fichier source modifié |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy (réutilisé). Chromium embarqué Cursor, WebGPU réel.

## Recette navigateur

Réglages → Studio → Sélection. Capture : `.impeccable/review/g12-studio-selection.png`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Sans sélection | Dupliquer et aligner off ; supprimer si lettres ; recentrer si objets | Live + CPU : après ajout mascotte sans pick, Dupliquer off (« au moins un objet »), Aligner off (« au moins deux objets »), Supprimer « dernière lettre », Recentrer « toute la scène » |
| Sélection après Malaxer | Pick canvas en mode main | Malaxer pressé ; clic mascotte (gauche de JELLY) → « 1 objet sélectionné », Dupliquer « objets sélectionnés » |
| Explorer puis re-sélection | Historique/gestes cohérents ; pick encore possible | Entrée Explorer : Annuler/Rétablir off, titre « Annuler : Ajouter une mascotte » conservé ; flèches ; Échap → mode Déplacer, « Annuler : Explorer ». Clic à côté désélectionne. Re-pick mascotte → 1 objet |
| Dupliquer puis Annuler/Rétablir | Copie + une entrée, undo/redo | 7 → 8 objets, `Annuler : Dupliquer`, geste canvas `rest`. Studio Annuler → 7 objets, Rétablir actif. Studio Rétablir → 8 objets |
| Supprimer puis Annuler | Objet ôté, undo | 8 → 7, sélection vidée, Dupliquer off, `Annuler : Supprimer`. Studio Annuler → 8 objets et 1 objet resélectionné |
| Aligner puis Annuler | Même hauteur, undo des positions | CPU uniquement (`tmp_6f1e082b`) : `moveObjects` puis align Y unique, undo restaure. Live : Aligner resté off (une seule mascotte ciblée) |
| Défaut sans sélection | Aide explicite | Titres « au moins un objet / deux objets / dernière lettre / toute la scène / Rien à annuler · rétablir » |
| Moteur sans historique | Annuler off | CPU : mock volumétrique `history: false` |
| Transaction / busy | Historique et éditions off | CPU : `beginTransaction` et `status: busy` |
| Raccourcis du champ texte | Cmd/Ctrl+Z restent dans le champ | Saisie `JELLYX` dans Composition, scène inchangée (7 objets). Keydown `Meta+Z` synthétique : historique encore `Annuler : Supprimer`. Undo natif du champ non observé (événement non trusted) |
| Focus et fermeture | Tabulation ; Échap ferme ; retour canvas | Boutons `tabIndex=0`. Échap depuis Studio Annuler ferme le panneau (`hidden`/`inert`, Réglages collapsed). Focus observé sur `body`, pas sur Réglages (`shell.ts`, hors périmètre). Clic canvas ensuite resélectionne (1 objet) |
| Clic action UI | Aucun geste scène | Avant/après Dupliquer : `canvas.dataset.gesture === "rest"` |

## Fichiers

- `src/ui/selection-actions.ts` (inchangé)
- `src/ui/chrome.ts` (branchement Studio, inchangé)
- `scripts/verify-ui-selection.ts` (inchangé)
- `package.json` (`verify-ui-selection`)

## Limites

- Le picking canvas n’est pas réimplémenté ici : la sélection arrive de `presentation.selection`.
- Annuler/Rétablir de la barre restent ; le Studio en a une copie textuelle avec les mêmes commandes.
- Aligner live à deux objets : non rejoué (une mascotte ciblée). Couvert CPU.
- Undo clavier natif dans le champ : non prouvé avec un événement trusted.
- Après Échap, le focus n’est pas revenu sur Réglages : à traiter dans le shell (G01), pas dans ce composant.
- Recette tactile et zoom 200 % : G10.
- Un tirage Malaxer avec déplacement n’a pas créé d’entrée « Malaxer » : le pick a sélectionné sans checkpoint de déformation. L’entrée suivante a été « Explorer ».
