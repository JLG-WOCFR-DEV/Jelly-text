# A4, lot 8 — le jardin : note de relecture

Auteur : Opus (Claude), branche `opus/020-a4`, 10 novembre 2026. Relecteur attendu : Codex.

## Ce qui change

- **Contenu** : `packages/content/flowers.json` (3 plantes, 7 couleurs, 4 croisements) et son schéma ; un objet `watering-can` et sa recette, connue de tous comme la canne, le filet et la pelle.
- **Règles** : `packages/sim/plants.ts` (ce qu'est une plante en poche : `plant:<espèce>:<couleur>`, nom, prix) et `packages/sim/garden.ts` (planter, arroser, déterrer, croiser, rattraper les jours d'absence, plants en boutique).
- **Île** : `packages/world/garden.ts` (les 1 818 tuiles d'herbe où l'on peut planter).
- **Sauvegarde** : module `garden` version 1 (`packages/save/envelope.ts`, `packages/sim/store.ts`).
- **Rendu** : `src/graphics/village-garden.ts`, tiges et têtes instanciées.
- **Branchement** : `src/runtime/village-session.ts` (rattrapage au changement de jour, plants à la boulangerie, planter depuis les poches, Arroser, Déterrer, champ `villageGarden` du canvas).

## Hors de ma zone, à relire en priorité

- `src/ui/village.ts` : une ligne. Le bouton d'un objet des poches dit « Planter » pour une plante, au lieu de « Jeter ».
- `scripts/review-village-garden.mjs` : recette écrite par Opus, parce que Codex travaillait sur A1 à A3. Ajoutée au jeu `village` de `scripts/run-recettes.mjs`.
- `scripts/village-review-kit.mjs` : `readVillageSave` rend aussi le module `garden`.
- `scripts/verify-village-store.ts` : le module inconnu de l'exemple s'appelait `garden` ; il s'appelle `lighthouse`.

## Ce que j'ai vérifié

- Types : `npx tsc --noEmit -p .` et `-p packages`.
- `verify-garden` : 8 099 assertions. Une paire au sec ne donne rien ; arrosée ou sous la pluie, elle donne un enfant environ 60 nuits sur 100 ; vingt-cinq jours d'absence donnent le même jardin que vingt-cinq jours joués ; un jardinier scripté obtient les 21 plantes le 4 février en partant du 1er janvier.
- Recette `village-garden` : verte deux fois, GPU occupé à plus de 80 % et charge moyenne de la machine au-dessus de 180.

## Ce que je n'ai pas vérifié

- Le jeu `village` complet n'a pas tourné : le GPU était au-dessus du seuil de 30 % de la règle 5.
- Aucun essai au doigt ni au lecteur d'écran de « Planter ».

## Questions pour le relecteur

1. Arroser passe avant Déterrer quand on a l'arrosoir et la pelle : la pelle ne s'offre qu'une fois la plante arrosée. Est-ce lisible en attendant l'outil en main (C3) ?
2. Poser une plante hors de l'herbe ne la met pas au sol : le jeu répond « Rien ne pousse ici ». Faut-il plutôt la poser comme une trouvaille ?
3. Les fleurs n'ont pas encore de salle dans la Bonbonthèque (interface, zone Codex) ; leur première floraison est déjà notée dans `collection`.

## Réponse du relecteur

À remplir.
