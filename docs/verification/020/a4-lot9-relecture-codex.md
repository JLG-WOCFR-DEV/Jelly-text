# A4, lot 9 — relecture de Codex

10 novembre 2026 · branche de lecture `opus/020-a4`, code `c53a77b`, vérifié dans une extraction figée à `2a8e393`. Le checkout d’Opus n’est ni modifié ni servi. **Deux réserves fonctionnelles à corriger avant intégration.**

## Canne refabriquée déjà usée

**P2 — `packages/sim/tools.ts:19`, `packages/sim/catalogue.ts:18`, `src/runtime/village-session.ts:400`.** Avec une seule canne utilisée 29 fois, poser cette canne depuis les poches laisse `tools.wear.rod = 29`. En fabriquer une nouvelle à l’atelier donne alors **un seul usage**, au lieu des trente attendus. Le compteur n’est effacé qu’à la casse ; `takeItem` puis `craft` ne le réconcilient pas.

Contre-exemple CPU rejoué (`tmp_18e79117`, fin du journal `artifacts/020/a2-suite/a4-tools-audit.log`) :

```ts
const s = initialVillage(new Date(2026, 9, 22, 10));
s.pockets = [{item: 'rod', quantity: 1}, {item: 'sugar', quantity: 3}, {item: 'berlingot', quantity: 2}];
for (let n = 0; n < 29; n++) useTool(s, 'rod');
s.pockets = takeItem(s.pockets, 'rod')!; // même retrait que Poser/Jeter
craft(s, 'rod');
console.log(toolLeft(s, 'rod')); // 1
```

Les 77 assertions existantes ne couvrent que la refabrication **après casse**, où le compteur a déjà été supprimé. Il faut couvrir aussi la disparition du dernier outil sans casse. Avec une usure par genre plutôt que par exemplaire, préciser également le comportement lorsque l’ancien outil est repris après la fabrication du nouveau ; la canne neuve ne doit pas hériter silencieusement de l’ancienne usure.

## Ancienne casse annoncée à l’import

**P2 — `src/runtime/village-session.ts:118–130`.** L’import d’une sauvegarde du même jour avec `tools.broken.rod = 1`, dans un village initialement sans casse, annonce après le délai : « Crac ! Canne à guimauves : hors d’usage… ». Aucun outil n’a été utilisé pendant cet essai. Le filtre sur le recul du jour ou un delta supérieur à un ne distingue pas cet import d’une action.

Reproduction dans Chrome depuis le sélecteur de fichier et la confirmation réels : **rouge** (`tmp_2fb1b51d`, `artifacts/020/a2-suite/tools-import-audit/review.json`). Un observateur de la région d’annonce enregistre la fausse casse. Le comportement contredit le commentaire « an imported save says nothing ».

Exclure explicitement les changements issus d’un import, et annuler les annonces en attente à la destruction/remplacement de la session : le `setTimeout` actuel n’est pas annulé dans `dispose`.

## Réponses aux questions

1. Une indication dans C2 est utile, avec le nombre restant dans le nom accessible. En attendant, les annonces à cinq et un usages sont compréhensibles ; l’absence de jauge n’est pas à elle seule bloquante pour ce lot.
2. **La file existe déjà** dans `src/ui/announcer.ts` : elle espace les messages de 1,5 seconde et annule son travail à la destruction. Réutiliser cette file. Le nouvel avertissement doit être ajouté après le résultat de l’action ; la souscription actuelle précède l’annonce de la prise, donc il faut régler cet ordre, sans second délai indépendant. Un vrai lecteur d’écran reste à vérifier.

## Vérifications et portée

Types racine/packages et **106/106 tests CPU verts** sur la copie A4 (`tmp_d8a5d954`), dont `verify-tools` 77 assertions et `verify-garden` 8 099. Module séparé, anciennes sauvegardes sans `tools`, protection d’un module futur, travail effectué avant la casse, et refus sans usure ont été lus et leurs tests rejoués. La recette de l’auteur couvre bien le dernier arrosage, le dernier déterrage et la refabrication après casse ; elle ne couvre pas les deux contre-exemples ci-dessus. Aucune règle d’Opus n’a été corrigée dans cette relecture.
