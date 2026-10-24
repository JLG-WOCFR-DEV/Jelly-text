# Paquets purs

Plan 019, phase 0. Ces dossiers contiennent la logique du jeu sans DOM, sans three et sans interface. Ils tournent dans le navigateur, dans un Worker et dans Node, ce qui permet de les tester sur CPU.

| Paquet | Rôle | Peut importer |
| --- | --- | --- |
| `content` | Données du jeu et leurs schémas | rien |
| `sim` | Simulation du village : horloge, état, objets, habitants, économie, activités, saisons | `content` |
| `world` | Lieux et déplacements : grille de marche, pose des meubles, emplacements des promenades | `content`, `sim` |
| `save` | Sauvegarde et migrations | `content`, `sim` |

On importe un paquet par son alias : `import {hash} from "#sim/clock.ts"` (champ `imports` de `package.json`, compris par Node, Vite et TypeScript). Dans un même paquet, on garde les chemins relatifs.

## Règles vérifiées

`scripts/verify-architecture.mjs`, lancé en tête de `npm test` :

- aucun import de `three` ni des dossiers `src/ui`, `src/graphics`, `src/runtime`, `src/services` ou `apps/` ;
- les dépendances entre paquets suivent le tableau ci-dessus ;
- `tsc -p packages` compile ces paquets **sans la bibliothèque DOM**, transitivement. Seules les fonctions déclarées dans [`host.d.ts`](host.d.ts) sont disponibles.

En attendant les phases 1 et 2, `sim` et `world` atteignent encore quelques modules purs de `src/` (types de la composition, solides et eaux de la ville, physique). Le test les liste ; ils rejoindront `packages/jelly` et `packages/world`.
