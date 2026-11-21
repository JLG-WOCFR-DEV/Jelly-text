# F1 · Les répliques des dix habitants

Branche `codex/020-f1`, partie de `f47f1b5`. Relecture demandée à Astra.

## Choix des répliques

`packages/content/villagers.json` contient 80 répliques françaises distinctes par habitant. Chaque voix a 28 répliques courantes, 6 pour chacun des quatre moments de la journée, 4 pour chacune des quatre saisons, 4 par état de précipitations et 4 à partir de trois cœurs d’amitié. Le schéma impose la forme et les effectifs de chaque groupe. Les textes courants parlent de goûts, de questions et de situations possibles. Les textes conditionnels s’appuient sur leur condition. Les 800 répliques ont été relues pour écarter les souvenirs, cadeaux ou trouvailles que le jeu ne sait pas établir.

`packages/sim/lines.ts` est le seul fichier de règles modifié. Il consulte le jour sauvegardé, l’heure du jeu et l’amitié enregistrée. La météo logique vient de ce jour, avec la même règle en qualité Eco et en mouvement réduit. Les observations éphémères que le runtime transmet encore ne composent plus de phrases. Le curseur journalier existant parcourt les répliques admissibles sans répétition tant que le contexte reste fixe. La sauvegarde garde son format.

## Vérifications

- Les deux vérifications TypeScript et les 114 tests CPU passent sur Portly. `verify-content` décode les tables en mode strict, couvre les seuils horaires et d’amitié, les quatre saisons, les deux météos et les 1 600 combinaisons retenues. Le test épuise chaque groupe admissible et vérifie sa reprise dans le même ordre. `verify-voice` couvre les 800 répliques et leurs 18 051 syllabes, entre 104 et 1 381 Hz. Trois questions de Dragée dépassaient la plage de sa voix. Leur reformulation respecte la limite existante.
- `village-dialogue` passe seule sur 5274 au départ à 2 % de GPU. La recette confronte les premières phrases de Guimauve et de Réglisse au catalogue admissible depuis une sauvegarde neuve. Elle exerce aussi l’écriture, le babil, une demande, le clavier, la manette simulée, le toucher et le mouvement réduit à 320 px. Les captures de Guimauve et de la bulle à 320 px ont été regardées. Le rapport ne relève aucune erreur de rendu.
- Le jeu `--set village` passe **30 recettes sur 30 au premier essai**, avec un GPU de 0 à 99 % avant le lancement des recettes. Aucun incident JavaScript ni erreur de rendu signalée.

Rapports locaux dans `artifacts/020/f1-verification/`. Cadence non mesurée pour ce lot.

## Points à relire

1. Cohérence des voix et des groupes textuels, notamment les phrases du soir, d’hiver et d’amitié.
2. Sélection à partir du jour sauvegardé et de l’heure du jeu. Le lecteur d’une ancienne sauvegarde doit pouvoir reprendre son curseur.
3. Compatibilité de l’export plat du catalogue avec le test des voix et les consommateurs de `VILLAGERS`.
