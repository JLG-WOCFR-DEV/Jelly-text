# Dépendances — 23 octobre 2026

Les versions précédentes sont celles résolues dans le verrou npm avant la migration.

| Paquet | Avant | Après |
| --- | --- | --- |
| `three` | 0.185.1 | 0.186.1 |
| `@types/three` | 0.185.4 | 0.186.0 |
| `typescript` | 5.9.3 | 7.1.0-beta |
| `vite` | 7.3.6 | 8.3.5 |

TypeScript 7.1 est encore en bêta : la dépendance est fixée à cette version exacte. Le [billet officiel](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-beta/) décrit les nouveautés. Utiliser `npm ci` pour retrouver les versions de `package-lock.json`. Node 22.18 ou plus récent permet aussi d'exécuter les vérifications TypeScript directement avec Node.

## Usages appliqués

- **Compilation native.** Les commandes `typecheck` et `build` utilisent le nouveau compilateur via le même exécutable `tsc`. Il n'y a aucun consommateur de l'ancienne API JavaScript du compilateur à migrer dans ce dépôt.
- **Bibliothèque ES2026.** `tsconfig.json` active ses déclarations, en conservant la cible syntaxique ES2022. Dans `src/services/share-link.ts`, `Uint8Array.toBase64()` et `Uint8Array.fromBase64()` remplacent les chaînes binaires intermédiaires quand ces méthodes sont disponibles. Les replis `btoa`/`atob` conservent la compatibilité des navigateurs et des liens existants. Les tests croisent les encodeurs et décodeurs natifs et anciens.
- **WebGPU dans les types DOM.** Le fichier local `src/webgpu-shim.d.ts` est supprimé. Les passes du laboratoire et du maillage utilisent les vrais `GPUBindGroup`, `GPUBindGroupLayoutEntry` et encodeurs. Le chronométrage utilise `GPUQuerySet` et les signatures officielles, sans interfaces manuelles ni conversions vers des types opaques.
- **Nouveau type de `HTMLElement.hidden`.** La bascule du panneau Ajouter convertit explicitement sa valeur en booléen, car les déclarations DOM prennent aussi en compte `hidden="until-found"`.

Activer une bibliothèque TypeScript n'ajoute aucun polyfill : tout nouvel usage d'une API ES2026 dans le navigateur doit vérifier sa disponibilité ou respecter une compatibilité documentée.

## Autres endroits pertinents

| Nouveauté | Endroit | Suite possible |
| --- | --- | --- |
| `Map.getOrInsertComputed()` dans les types ES2026 | `src/sdf/mascot-optics.ts` : cache `diameters` ; `src/sdf/field.ts` : `verticalBoundsCache` | Simplifier le calcul à la première lecture quand le support navigateur retenu le permet. Conserver les branches actuelles évite d'ajouter un repli dans ces chemins fréquents. |
| Content mappers TypeScript 7.1 | Les pages `scripts/verify-*.html` qui embarquent du JavaScript | Étudier leur vérification statique si un mapper HTML adapté est adopté. Ces scripts ne font actuellement pas partie du programme TypeScript ; la vérification dans Chrome reste nécessaire. |

## Adaptations des autres dépendances

Vite 8 utilise Rolldown. `vite.config.ts` remplace `build.rollupOptions.output.manualChunks` par `build.rolldownOptions.output.codeSplitting`, avec un groupe dédié à Three.js. Les décodeurs Draco restent copiés depuis le paquet installé et leurs URL restent locales. Voir le [guide de migration Vite 8](https://vite.dev/guide/migration).

L'adaptateur aux détails internes de Three.js est fixé à la révision 186. Les tests de cycle de vie exécutent ses véritables gestionnaires, avec un périphérique doublé : le registre mémoire utilise désormais des clés faibles et chaque entrée de ressource libérée est vérifiée individuellement. Voir le [guide Three.js r185 → r186](https://github.com/mrdoob/three.js/wiki/Migration-Guide#185--186).

## Reproduire les vérifications

```sh
portly status
job_id="$(portly temp 'npm run typecheck -- --extendedDiagnostics && npm run check' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

`check` couvre les tests CPU, le cycle de vie GPU, le typage, le build et les contrôles de distribution, dont la cohérence des décodeurs Draco. Les recettes Chrome du dépôt vérifient séparément le rendu WebGPU et les parcours interactifs.

## Résultats de cette migration

Vérifications sous Node 26.12.1 et Chrome 155.0.8059.86, toutes lancées via Portly :

| Contrôle | Résultat |
| --- | --- |
| `npm run typecheck -- --extendedDiagnostics` | Réussi, aucune erreur. |
| `npm run check` (`tmp_14a4e2b9`) | Réussi : tests, typage, build et 47 fichiers de distribution vérifiés. |
| `scripts/verify-share-link.ts` | 18 assertions, dont les échanges entre les codecs natifs et anciens. |
| `scripts/review-first-visit.mjs`, serveur de développement puis build compilé | Réussi sur ordinateur et téléphone simulé : rendu WebGPU, aucune erreur JavaScript, ressources applicatives locales chargées. |
| `scripts/review-salon-basin.mjs`, serveur de développement | Réussi : saut sur le canapé, ajout du bassin, plongeon et sortie de l'eau. |
| `npm audit --json` | Aucune vulnérabilité signalée. |

Les captures et rapports Chrome de cette session sont dans `/private/tmp/jelly-deps-20261023/`. Les sondes automatiques de favicon renvoient toujours 404. Le build signale les chunks supérieurs à 500 ko (entrée 540 ko, Three.js 1 024 ko) et l'import dynamique de `library-store.ts` également importé statiquement ; les contrôles de distribution passent avec ces avertissements.
