# Applications

Plan 019, phase 0. Deux pages assemblent les mêmes paquets (`packages/`) et le même moteur (`src/`).

| Application | Adresse            | Rôle                                                                                    |
| ----------- | ------------------ | --------------------------------------------------------------------------------------- |
| `studio`    | `/` (`index.html`) | L'éditeur Jelly Text : tous les outils, décors, liens de partage, exports, laboratoire. |
| `game`      | `/apps/game/`      | Le village joué : le fantôme bleu incarné dès le lancement, sans outils d'édition.      |

Avec `?diagnostics=1`, la page du jeu affiche un compteur d'images (médiane, p95, habitants dehors) lisible sur un téléphone.

Chaque page fixe son profil sur `<html data-profile>` et le passe à `startGame(…, {profile})`. Le profil `game` masque la barre d'outils, garde le joueur incarné et ignore les raccourcis d'édition. `scripts/verify-architecture.mjs` interdit qu'une application importe l'autre.

## Ce qui reste partagé

- `startGame` (`src/runtime.ts`) sert les deux pages ; il monte encore l'interface d'éditeur, que le profil `game` cache.
- Les meubles posés vivent dans la sauvegarde (module `world`, phase 2). Une sauvegarde plus ancienne adopte une fois ceux du brouillon `jelly-text-draft-v1` ; ensuite la sauvegarde fait foi pour les deux pages.
- La racine reste l'éditeur pour que les recettes Chrome existantes, qui passent par ses outils, restent valables. Ouvrir le jeu à la racine est une décision à prendre ensuite.
