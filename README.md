<!-- readme-explicatif-fr -->

# Jelly Text · Des lettres qui se comportent comme de la gelée

Jouer avec des caractères et des personnages déformables dans un salon ou un village, et observer leurs interactions avec le décor et l’eau.

*Version documentée sur la branche `codex/grok-g10-a11y`, révision `f935ca02`.*

![Aperçu navigateur de la revue du lot 5](docs/readme/01-apercu.webp)

*Aperçu navigateur de la revue du lot 5* [Source](https://github.com/JLG-WOCFR-DEV/Jelly-text/blob/f935ca02e49adbbb10ea125e9ff1c103af9ff08c/.impeccable/review/lot5-preview-http.png)

## L’idée centrale

La simulation fait évoluer une forme souple et son état de contact. Le matériau donne sa lecture gélatineuse, tandis que le champ d’eau propage les perturbations visibles.

## Suivre le code

- [`src/graphics/jelly-material.ts`](https://github.com/JLG-WOCFR-DEV/Jelly-text/blob/f935ca02e49adbbb10ea125e9ff1c103af9ff08c/src/graphics/jelly-material.ts)
- [`src/physics/water-field.ts`](https://github.com/JLG-WOCFR-DEV/Jelly-text/blob/f935ca02e49adbbb10ea125e9ff1c103af9ff08c/src/physics/water-field.ts)
- [`src/physics/wave-machine.ts`](https://github.com/JLG-WOCFR-DEV/Jelly-text/blob/f935ca02e49adbbb10ea125e9ff1c103af9ff08c/src/physics/wave-machine.ts)
- [`src/runtime.ts`](https://github.com/JLG-WOCFR-DEV/Jelly-text/blob/f935ca02e49adbbb10ea125e9ff1c103af9ff08c/src/runtime.ts)

## Stack technique

TypeScript, Three.js r185, WebGPU et Vite, sans framework d’interface.

## Déformation, contacts et eau

Une forme souple peut être décrite par des positions qui se déplacent sous l’effet des interactions et par des contraintes qui ramènent la matière vers sa forme de référence. Le shader prend en charge la couleur et les reflets. Un changement de brillance ne mesure donc directement ni la raideur, ni la géométrie de contact.

Dans la scène d’eau, étudier séparément la réaction de l’objet et l’évolution du champ d’onde. L’une se juge par la position et la déformation de la matière. L’autre se suit par les perturbations qui se déplacent sur la surface.

## Essayer

Déplacer un personnage, observer son retour à l’équilibre, puis provoquer le mouvement de l’eau et le laisser se propager à caméra fixe.

## Pour aller plus loin

- [Guide d’origine](README-GUIDE.md)
- [Tutoriel Nodevember de yapitw, modèle éditorial](https://github.com/yapitw/nodevember/blob/main/2026/day02-furniture-v3-corner/tutorial/README.md)
