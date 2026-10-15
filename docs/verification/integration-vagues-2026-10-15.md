# Intégration de la machine à vagues — 15 octobre 2026

Lot R2 de la [feuille de route 008](../../plans/008-roadmap-mascotte-eau.md) : relecture et intégration du travail de Codex ([rapport](machine-vagues-2026-10-14.md), [plan 007](../../plans/007-bassin-machine-a-vagues.md)).

## Relecture

- Les six fichiers mascotte réservés n’ont pas été modifiés. `jelly-sound.ts` n’a reçu que les sons `wave` et `splash`.
- Les lots 0 à 6 sont intégrés en un commit. Les 66 Mo de preuves (143 fichiers) sont réduits à une sélection recompressée ; l’original reste sur la branche locale `codex/machine-vagues` (`0414aab`).
- `npm run check` est vert via Portly, nouveaux tests compris (`verify-water-field`, `verify-wave-machine`, `verify-water-play`, `verify-ui-waves`, `test:basin`).

## Réserve de performance : cause réelle et correction

Codex mesurait 33 ms (p95 35 ms) avec huit corps en Tempête et l’attribuait au maillage commun des gelées regroupées. La bissection dans Chrome (1280 × 860, même hôte) montre autre chose :

| Configuration (8 corps) | Médiane | p95 |
| --- | ---: | ---: |
| Bassin, machine arrêtée | 33,3 ms | 33,4 ms |
| Bassin sans réflexion, sans transmission de l’eau, sans caustiques ni ombre recalculées | 33,3 ms | 34–35 ms |
| **Sol uni, sans bassin**, mêmes formes (lapin, mochi, nuage) | 31,5 ms | 35,3 ms |
| Bassin, **huit gouttes** au lieu des formes | 16,7 ms | 18,7 ms |

Le coût ne vient ni de l’eau ni des vagues, mais des **formes de personnage autres que la goutte**. `mascotShapeFront` cherchait la surface avant par bisection sur la SDF à chaque appel (2 à 2,7 µs pour le lapin et le nuage). Un visage interroge environ 1 600 points par image, ce qui fait environ 25 ms de CPU pour huit personnages, hors des étapes mesurées par les diagnostics. Les mascottes au repos s’endorment et ne recalculent plus leur visage ; dans l’eau, elles bougent sans arrêt, ce qui révèle le coût.

**Correction** ([mascot-shapes.ts](../../src/sdf/mascot-shapes.ts)) : profondeur avant échantillonnée une fois par forme (grille de 96 cellules, 15 à 18 ms à la première utilisation), interpolée à l’intérieur, avec retour à la bisection exacte près de la silhouette. Une consultation coûte 0,02 à 0,04 µs, contre 2 à 2,7 µs auparavant.

| Après correction (8 corps, bassin) | Médiane | p95 | Cible plan 007 |
| --- | ---: | ---: | ---: |
| Machine arrêtée | 16,7 ms | 17,5 ms | — |
| **Tempête** | **16,7 ms** | **18,5 ms** | ≤ 20 ms ✔ |

Mesures sur 10 s après 25 s de chauffe ([capture](machine-vagues-2026-10-14/integration-huit-tempete.jpg)). Tests de surface et de visage des six formes verts (`verify-mascot`, `verify-mascot-shapes`).

## Reste à vérifier

- **À l’œil** : suivre une crête jusqu’à la paroi puis son retour dans « Grosses vagues ».
- **À l’oreille** : sons d’eau ; silence dans un onglet réellement masqué.
- **Téléphone réel** (R8).
