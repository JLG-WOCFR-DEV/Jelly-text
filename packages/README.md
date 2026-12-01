# Paquets purs

Plan 019, phase 0. Ces dossiers contiennent la logique du jeu sans DOM, sans three et sans interface. Ils tournent dans le navigateur, dans un Worker et dans Node, ce qui permet de les tester sur CPU.

| Paquet    | Rôle                                                                                                                   | Peut importer    |
| --------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `content` | Données du jeu et leurs schémas                                                                                        | rien             |
| `sim`     | Simulation du village : horloge, état, objets, habitants, économie, activités, saisons                                 | `content`        |
| `world`   | Lieux et déplacements : grille de l'île (`island.ts`), grille de marche, pose des meubles, emplacements des promenades | `content`, `sim` |
| `save`    | Sauvegarde et migrations                                                                                               | `content`, `sim` |

On importe un paquet par son alias : `import {hash} from "#sim/clock.ts"` (champ `imports` de `package.json`, compris par Node, Vite et TypeScript). Dans un même paquet, on garde les chemins relatifs.

## Contenu

Les objets, prix, meubles, recettes, habitants, répliques et créatures (`critters.json` : poissons, insectes, fossiles et coquillages, avec leurs mois, heures, lieu et rareté) vivent dans `content/*.json`. Leur forme est décrite dans [`content/schema.ts`](content/schema.ts) avec `effect/Schema`. On y ajoute un objet ou une réplique sans toucher au code.

`scripts/verify-content.ts` décode chaque fichier (une clé inconnue est une erreur) et contrôle les références croisées : ingrédients connus, recette pour chaque meuble, formes et parfums connus du moteur, maisons présentes dans le plan de ville. Le jeu n'importe que les types des schémas : la validation n'alourdit pas le bundle.

Deux listes restent dans le code parce que les types en dépendent : `VILLAGER_IDS` (`sim/residents.ts`) et `DECOR_IDS` (`sim/catalogue.ts`). Le test exige qu'elles correspondent exactement au JSON, dans le même ordre. Les règles du jeu (demandes du jour, courrier, ouvertures de réplique selon le contexte) sont encore dans `sim`.

## Sauvegarde

`save/envelope.ts` définit le format 2 : un fichier JSON `jelly-save` avec un module versionné par système (`village`, `herbarium`, `frost`, et `world` pour les meubles de l'île depuis la phase 2). Un module d'une version plus récente protège la sauvegarde : le jeu reste jouable mais n'écrit plus, pour ne rien perdre. Un module inconnu est conservé tel quel à chaque écriture.

`save/store.ts` possède l'état : lectures et changements synchrones, écritures asynchrones vers un backend (`SaveBackend`), une à la fois. Le navigateur utilise IndexedDB (`src/services/save-backend.ts`), les tests un backend en mémoire. Au premier lancement, l'ancienne clé `jelly-village-v1` est migrée et écrite aussitôt ; elle n'est ensuite plus lue ni modifiée, ce qui permet de revenir à une ancienne version du jeu. `exportText` et `importText` servent au fichier de sauvegarde proposé dans le panneau Village.

Les recettes Chrome lisent la sauvegarde par `readVillageSave` et `waitForVillageSave` (`scripts/village-review-kit.mjs`). Pour préparer un village, elles écrivent l'ancien format et vident la base : l'application passe alors par la vraie migration.

## Règles vérifiées

`scripts/verify-architecture.mjs`, lancé par `npm test` :

- aucun import de `three` ni des dossiers `src/ui`, `src/graphics`, `src/runtime`, `src/services` ou `apps/` ;
- les dépendances entre paquets suivent le tableau ci-dessus ;
- `tsc -p packages` compile ces paquets **sans la bibliothèque DOM**, transitivement. Seules les fonctions déclarées dans [`host.d.ts`](host.d.ts) sont disponibles.

En attendant les phases 1 et 2, `sim` et `world` atteignent encore quelques modules purs de `src/` (types de la composition, solides et eaux de la ville, physique). Le test les liste ; ils rejoindront `packages/jelly` et `packages/world`.
