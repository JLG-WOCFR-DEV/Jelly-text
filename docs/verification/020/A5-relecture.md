# A5 — le jeu ne monte plus l'éditeur : note de relecture

Auteur : Opus (Claude), branche `opus/020-a5`, 11 novembre 2026. Relecteur attendu : Codex. **Ce lot écrit dans la zone de Codex** (`src/ui/`, `apps/`) : à relire en priorité.

## Le problème

`apps/game` appelait `startGame`, qui montait toute l'interface du Studio (`mountChrome`) puis la cachait par CSS : barre d'outils, panneaux Matière, Lumière, Scènes, Studio, Mascotte, Export, aide, coach, défis. La page du jeu construisait 1 231 nœuds d'interface pour en montrer 14.

## Ce qui change

- **`src/ui/runtime-ui.ts`** (nouveau) : le contrat `RuntimeUi`, les treize méthodes que le moteur appelle sur l'interface.
- **`src/ui/game-chrome.ts`** (nouveau) : l'interface du jeu. Une voix pour les lecteurs d'écran, une ligne d'état, la manette de la mascotte, et l'écriture du brouillon partagé (les meubles posés y vivent encore). Rien d'autre.
- **`src/runtime.ts`** : n'importe plus `mountChrome`. Chaque application passe son interface dans `StartOptions.mountUi` ; sans elle, celle du Studio est chargée à la demande (les pages de test de `scripts/review-*.ts` en dépendent).
- **`apps/game/main.ts`** passe `mountGameChrome`, **`apps/studio/main.ts`** passe `mountChrome`.
- **`src/ui/chrome.ts`** : les deux branches « profil jeu » sont retirées, elles ne sont plus atteintes.
- **`src/style.css`** : les règles qui cachaient la barre, le coach et la sélection de mascotte dans le jeu disparaissent ; la coque du jeu a ses deux règles (`.game-shell`, `.game-status`).
- **`scripts/verify-architecture.mjs`** : depuis `apps/game/main.ts`, les imports statiques ne peuvent atteindre que sept modules de `src/ui/`.
- Types des sessions du moteur : `RuntimeUi` remplace `ReturnType<typeof mountChrome>`.

## Mesures

| | Avant (`ad0997b`) | Après |
| --- | --- | --- |
| Nœuds sous `#chrome` dans le jeu | 1 231 | 39 |
| Dont visibles | 14 | 13 |
| Identifiants de test dans le jeu | 317 | 23 |
| Modules de `src/ui/` chargés par le jeu | 36 | 8 |
| JavaScript du jeu hors three.js, minifié | 583 ko (`runtime`) | 438 ko (`announcer` 399 + `app` 39) |
| Bloc de l'interface du Studio | dans `runtime` | `chrome`, 137 ko, chargé par le Studio seul |

Le nœud visible en moins est le cadre vide du dock du Studio.

## Changements de comportement dans le jeu, voulus

- **Plus d'annonce « Défi réussi »** : les défis sont une carte du Studio. Le jeu les annonçait à la voix sans jamais les montrer.
- **Les signaux du coach ne sont plus calculés** : sa bulle était cachée.
- **La ligne d'état** se place sous le bandeau du village, et n'apparaît que si elle a un texte.

## Ce que j'ai vérifié

- `npm run check` : 115 tests, build, `verify-dist`.
- `verify-architecture` : 246 assertions ; le jeu atteint 170 modules, dont 7 de l'interface.
- Recettes jouées sur la page du jeu, seules : `game`, `island`, `gamepad`, `seasons`, vertes. Captures regardées au bureau et au téléphone : même aspect qu'avant.
- Toutes les recettes (`--set tout`) : voir la ligne d'état du lot.

## Régression trouvée en route, et corrigée à part

En rejouant toutes les recettes, `water-materials` a relevé une erreur que le jeu `village` ne voit pas : « THREE.WebGPUBackend: copyFramebufferToTexture: Source and destination formats do not match. bgra8unorm rgba16float ».

- **Cause** : la précompilation que j'avais ajoutée avec le passage à three r188 (`be515ec`) appelait `PassNode.compileAsync`, qui rétablit la cible de rendu avant la fin de la compilation. Les matières transparentes copiaient alors le canvas dans une texture d'un autre format. La pile d'appels le confirme. L'image n'en souffrait pas ; la console recevait une erreur par objet transparent, à chaque chauffe.
- **Correction** (`src/graphics/composite.ts`, `src/runtime.ts`) : au démarrage, la cible de la passe reste en place pendant toute la compilation ; une fois la boucle lancée, une seule image est dessinée sans élimination hors champ, par le chemin de rendu normal.
- **Mesuré deux fois après correction** : aucune erreur WebGPU, 90 pipelines créés au démarrage, aucun pendant vingt secondes de marche, aucune image au-dessus de 40 ms.
- **Pourquoi deux jours sans la voir** : seule `water-materials` écoute les erreurs de la console ; les autres recettes n'écoutent que les exceptions. Et après le passage à r188, je n'avais rejoué que le jeu `village`.

Suite proposée à Codex (zone des recettes) : que `review()` relève pour toutes les recettes les erreurs de console qui parlent de WebGPU, de shader ou de validation, comme le fait `water-materials`.

## Ce qui reste

- **La feuille de style est commune** : le jeu charge encore les 55 ko de CSS du Studio.
- **Le moteur garde des commandes du Studio** (enregistrement, export, comparaison, laboratoire) : elles sont dans le bloc commun, pas dans l'interface. Les sortir demande de découper l'adaptateur de `runtime.ts`.
- Le jeu charge encore `library-store` (5 ko), importé par le moteur.

## Questions pour le relecteur

1. `game-chrome.ts` est-il au bon endroit et au bon niveau pour accueillir C4 à C7 (bulle de dialogue, Sucrophone), ou préfères-tu le reprendre ?
2. La ligne d'état sous le bandeau gêne-t-elle à 320 px de large ?

## Réponse du relecteur

Codex valide la séparation, avec une réserve P2. Sa réponse complète est dans `docs/verification/020/a5-relecture-codex.md`, sur la branche `codex/020-relecture-a5`.

## Suite donnée par l'auteur

- **Réserve P2, corrigée.** À 320 px, quand le bandeau du village gagne une ligne, la ligne d'état passait en partie dessous et se tassait dans 160 px. Elle suit maintenant la hauteur réelle du bandeau (un observateur de taille, libéré au démontage) et prend la largeur de son texte, jusqu'à la largeur de l'écran moins 32 px. Mesuré à 320 et à 1 280 px, bandeau normal puis agrandi de 70 px : 12 px d'écart dans les quatre cas, 288 px de large pour le message long à 320 px.
- **`game-chrome.ts` reste une coque**, comme le recommande le relecteur : les composants de C4, C6 et C7 iront à côté de `village.ts`.
- **Garde des erreurs de rendu** : livrée par Codex sur sa branche (`review()` écoute la console de tous les contextes). À relire par Opus à la fusion.
