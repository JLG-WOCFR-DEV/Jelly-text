# Applications

Plan 019, phase 0. Deux pages assemblent les mêmes paquets (`packages/`) et le même moteur (`src/`).

| Application | Adresse | Rôle |
| --- | --- | --- |
| `studio` | `/apps/studio/` | L’éditeur Jelly Text, avec les outils, les décors, le partage et les exports. |
| `game` | `/` | Jelly World. Une nouvelle partie choisit son nom, son île et sa gelée à l’arrivée. |

Avec `?diagnostics=1`, la page du jeu affiche un compteur d'images (médiane, p95, habitants dehors) lisible sur un téléphone.

Chaque page fixe son profil sur `<html data-profile>` et le passe à `startGame(…, {profile})`. Le jeu monte son interface dédiée, garde le joueur incarné et ignore les raccourcis d’édition. `scripts/verify-architecture.mjs` interdit qu’une application importe l’autre.

## Ce qui reste partagé

- `startGame` (`src/runtime.ts`) sert les deux pages. Chaque point d’entrée lui fournit son interface.
- Les meubles posés vivent dans la sauvegarde (module `world`, phase 2). Une sauvegarde plus ancienne adopte une fois ceux du brouillon `jelly-text-draft-v1` ; ensuite la sauvegarde fait foi pour les deux pages.
- L’ancienne route `/apps/game/` redirige vers le village. Les anciens liens `/#scene=…` et `/?decor=…` redirigent vers le Studio avec leur fragment ou paramètres.
