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

À remplir.
