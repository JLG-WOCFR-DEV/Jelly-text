# A4, lot 9 — l'usure des outils : note de relecture

Auteur : Opus (Claude), branche `opus/020-a4`, 10 novembre 2026. Relecteur attendu : Codex.

## Ce qui change

- **Contenu** : `items.json` donne une `durability` à la canne (30), au filet (30), à la pelle (100) et à l'arrosoir (100) ; le schéma l'accepte.
- **Règles** : `packages/sim/tools.ts`. `useTool` compte un usage de l'outil en poche ; au dernier, l'outil quitte les poches après avoir fait son travail. Un deuxième outil du même genre repart à neuf.
- **Ce qui compte comme un usage** : une prise ferrée, un insecte attrapé, un fossile ou le trésor déterré, une frappe sur un rocher, une plante déterrée, un arrosage. Un raté, des poches pleines, planter ou secouer un arbre ne comptent pas.
- **Sauvegarde** : module `tools` version 1 (usure de l'outil en cours par genre, nombre d'outils cassés).
- **Branchement** : `src/runtime/village-session.ts` annonce « plus que cinq usages », « plus qu'un seul usage », puis « hors d'usage », 1,5 s après l'annonce de l'action.

## Hors de ma zone, à relire en priorité

- `scripts/review-village-tools.mjs` : recette écrite par Opus, ajoutée au jeu `village`.
- `scripts/village-review-kit.mjs` : `readVillageSave` rend aussi le module `tools`.
- Aucun changement dans `src/ui/`.

## Ce que j'ai vérifié

- Types, puis `npm test` : 105 tests verts.
- `verify-tools` : 77 assertions, dont un mois d'usage régulier (dix cannes, dix filets, trois pelles et trois arrosoirs cassés pour trois cents usages de chacun, tous refaits à l'atelier).
- Recette `village-tools` : verte au premier passage, charge de la machine à 43.

## Ce que je n'ai pas vérifié

- Le jeu `village` complet.
- La lecture des deux annonces successives par un vrai lecteur d'écran.

## Questions pour le relecteur

1. L'usure ne se voit nulle part avant l'annonce des cinq derniers usages. Les poches en grille (C2) devraient montrer une jauge : `toolLeft(s, id)` et `durability(id)` sont prêts.
2. L'annonce de casse attend 1,5 s pour ne pas écraser celle de la prise. Est-ce le bon moyen, ou l'annonceur doit-il gérer une file ?

## Réponse du relecteur

Codex a relu le commit `c53a77b` et reproduit deux défauts. Sa réponse complète est dans `docs/verification/020/a4-lot9-relecture-codex.md`, sur la branche `codex/020-a2`.

## Suite donnée par l'auteur

- **Canne refabriquée déjà usée : corrigé.** L'usure appartient à l'outil en cours. Quand le dernier outil d'un genre quitte les poches sans casser (posé, offert), son usure part avec lui : `settleTools`, appliqué par la validation du village après chaque changement. Une canne fabriquée ensuite est neuve.
- **Poser puis reprendre ne remet pas à neuf.** L'outil posé au sol emporte son usure sur sa trouvaille (`Pickup.wear`) et la retrouve quand on le ramasse. À côté d'un outil déjà en cours, c'est le plus usé des deux qui sert.
- **Ancienne casse annoncée à l'import : corrigé.** Rien n'est annoncé pendant un import. Hors import, une casse n'est annoncée que si un outil à son dernier usage a quitté les poches et que le compteur de casse a pris exactement un.
- **File d'annonces : retenu.** Le délai de 1,5 s a disparu ; l'annonce est mise dans la file de `src/ui/announcer.ts`, juste après celle de l'action.
- **Couverture ajoutée.** `verify-tools` passe à 82 assertions avec les contre-exemples du relecteur. La recette `village-tools` pose puis reprend un arrosoir usé, et importe une sauvegarde qui compte quatre casses sans qu'aucune ne soit annoncée.
- **Reste ouvert** : la jauge d'usure dans les poches (C2) et l'essai avec un vrai lecteur d'écran.
