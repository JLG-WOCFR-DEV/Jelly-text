# Lancer libre des mascottes

16 octobre 2026. Correction du retour apparent à un point de prise fixe et des lancers dans la mauvaise direction.

## Causes reproduites avant correction

- La prise attend l’application de façon asynchrone. Son premier déplacement était perdu et l’historique repartait du point initial après cette attente.
- Le relâchement ignorait ses propres coordonnées. Le dernier changement de direction pouvait donc être absent du lancer.
- La vitesse mélangeait l’aller et le retour d’un geste et ne vieillissait pas lorsque la main s’arrêtait. Un retour vers la gauche pouvait encore lancer à droite ; une main immobile gardait de l’élan.
- Le centre du corps avançait souvent de seulement 1 mm par pas physique. Dans la reproduction rapide, la main était à x = 0,1226 m et le corps encore à x = 0,0120 m : la peau s’étirait autour d’un centre presque fixe.

## Correction

La prise garde tous ses points dès le premier mouvement et consomme le point final au relâchement. La dernière trajectoire commande la vitesse ; un arrêt de plus de 80 ms la remet à zéro. Les événements espacés gardent un point de mesure précédent afin de conserver un lancer utilisable pendant une image lente. Un aller-retour jusqu’au point de départ reste un lancer, pas une tape.

Le centre rattrape maintenant la main progressivement selon la distance, sans dépendre d’une vitesse de souris indisponible dans les anciens clips. Le plafond existant de 15 mm par pas reste en place, ainsi que la déformation élastique. Les annulations, les autres pointeurs et les clics restent protégés.

## Tests

Via Portly :

- `node --experimental-strip-types scripts/verify-input.ts` : reproduction rouge `tmp_7f5f81ee` (premier point perdu, direction finale opposée, vitesse après arrêt).
- Même commande, `tmp_f4b6d96b` : reproduction rouge du centre resté derrière la main.
- Même commande, `tmp_d0e1769f` : vérification rouge des mouvements espacés avant leur correction.
- `npm run check` : vert (`tmp_42143b18`).
- Sur la dernière version, `verify-input.ts`, `verify-gestures.ts`, `verify-engine.ts`, `verify-physics.ts` et `npm run build` : verts (`tmp_1984dd64`). Le moteur réel conserve l’élan, l’historique et l’annulation des gestes.

Les régressions ajoutées passent par les véritables événements de `PlayInput`, l’admission asynchrone et `JellyWorld`, avec des horodatages déterministes. Elles couvrent aussi la poursuite de la trajectoire physique, le retour de balancier, la main immobile, les événements espacés et l’annulation.

## Navigateur

Navigateur intégré, 1084 × 1228, Lapin, outil Malaxer. Deux lancers natifs successifs à partir de positions différentes, sans recharger la scène entre les deux :

| Geste | Avant (x, y, z en m) | Après le relâchement |
| --- | --- | --- |
| Vers la gauche et le haut | 0,354 ; 0,036 ; −0,099 | 0,283 ; 0,117 ; −0,111 |
| Vers la droite et le haut | 0,248 ; 0,036 ; −0,117 | 0,366 ; 0,100 ; −0,139 |

Dans les deux cas, événement `release`, geste terminé et simulation toujours active. Les positions et hauteurs de relâchement diffèrent, sans retour au point du premier lancer. Les valeurs brutes sont dans `parcours.json`.

![Lancer vers la gauche](gauche.jpg)

![Lancer inverse depuis une autre position](droite.jpg)
