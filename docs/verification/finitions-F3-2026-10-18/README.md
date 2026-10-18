# F3 — Garder la composition sur la terre ferme

`seatObjectsForFloor(document, floor)` est pure. Elle lit les solides et les eaux du nouveau lieu, vérifie l’emprise des objets, évite les bassins, les murs trop hauts et les limites du décor, puis cherche par tours de 2 cm. Un mot garde sa translation et ses écarts quand il tient ; sinon les lettres cherchent chacune une place. Une greffe conserve son attache et suit exactement la translation de son hôte, avec son emprise prise en compte.

Le contrôleur effectue décor, déplacement et cadrage dans la même étape d’annulation. L’accueil non édité adopte la disposition du lieu : arc existant en ville, mot sur la rive gauche dans la rivière, disposition du salon et devant le bassin. Son état intact est lui aussi restauré par Annuler. Ses contacts temporaires sont réinitialisés par l’API publique de préparation, sans modifier les moteurs ni le solveur. Les compositions éditées passent par la recherche de placement.

## Vérification

```sh
node --experimental-strip-types scripts/verify-floor-seating.ts
node scripts/review-floor-seating.mjs http://127.0.0.1:5284/ docs/verification/finitions-F3-2026-10-18/final
npm run check
```

Portly ; **176 assertions CPU** : positions initiales hostiles (rivière et maison), trois allers-retours, pureté, annulation exacte, greffe, écarts d’un mot, accueil intact et état après édition/annulation. `npm run check` vert, journal `check.log`.

Chrome installé visible, WebGPU : trois tours complets ville → rivière → ville → salon → ville. Douze captures dans `final/`, mot JELLY lisible, six objets au sec, coordonnées de ville consignées en unités de plan via le kit. p95 indicatif final **18,3 ms**, médiane 16,7 ms. Les captures précédentes conservent le problème de cadrage et les contacts transitoires qui ont motivé la dernière correction.

## Limites

Pas de nouvelle règle de contact d’une partie greffée sur les meubles : ce solveur reste réservé. Si un objet est trop grand pour toute place sèche du décor, la commande est refusée et la composition restaurée. La recherche discrète trouve le premier candidat du tour le plus proche ; elle n’est pas une optimisation continue. Cadences de ce Mac, aucun téléphone physique. Poids de première visite traité en F4. Aucun fichier protégé modifié.
