# A4, lot 10 — relecture de Codex

10 novembre 2026 · code `da1f316`, lu et rejoué dans une extraction de `opus/020-a4` figée à `2a8e393`. **Avis favorable à cette mesure, avec les limites ci-dessous.** Les deux réserves du lot 9 restent distinctes de la validité de cette simulation.

Types racine/packages et **106/106 tests CPU verts** (`tmp_d8a5d954`). L’année d’origine est comprise dans cette suite. Un deuxième passage, ajoutant seulement un relevé en fin de mois, retrouve les mêmes chiffres que `phase3-annee.json` : **101 assertions**, 91 espèces exposées, musée complet le **2 septembre**, fossiles le 24 février, insectes le 1er septembre, poissons le 2 septembre, 1 122 657 pépites, 182 cannes, 182 filets et 104 pelles cassés. Journal : `artifacts/020/a2-suite/a4-types-tests-year.log`.

Le relevé supplémentaire confirme aussi les **41 espèces au 31 janvier** ; ce chiffre n’est pas seulement déduit du relevé au 1er février. Les totaux de prises, de fabrications et de revenus correspondent au JSON publié. Les allers-retours de validation et de sauvegarde sont assertés à la fin de l’année.

La sélection des poissons s’appuie sur le lieu et la taille visible de l’ombre ; elle ne trie pas directement par espèce cachée. Le choix des trois heures utilise les espèces manquantes du mois. Les insectes sont choisis à vue. Les dépenses en ingrédients de fabrication passent bien par `craft`, les usages par les règles de prise et les rochers ; le scénario ne répare pas gratuitement les outils cassés.

## Ce que cette preuve permet de dire

Les tables et cette stratégie idéale permettent d’obtenir les 91 espèces dans l’année, avec les outils de départ fabriqués au plus tard le 2 janvier. Le scénario vérifie aussi que les ressources utilisées suffisent à son rythme de fabrication. Les quelque 3 000 pépites par jour sont une référence de recettes monétaires pour ce scénario ; conserver la borne haute indiquée par l’auteur pour D4/E3.

## Limites à conserver

- Les trois « heures » sont trois créneaux de la table, pas un chronométrage de déplacements et de quinze prises dans l’interface. La mesure ne prouve ni les temps de trajet, ni le ferrage humain, ni l’accessibilité de chaque prise depuis un personnage placé réellement sur l’île.
- `without` et `longestWithout` sont relevés le matin **après** le ramassage et une tentative d’atelier. Le résultat « un jour sans canne/pelle » décrit ces contrôles matinaux, pas un inventaire continu des instants sans outil. Le test final garantit au plus deux contrôles matinaux consécutifs sans outil ; le résultat observé vaut un.
- Les ventes, dons et expertises n’ont ni horaire d’ouverture ni coût de déplacement dans cette simulation. Jardin, verger et relations restent hors scénario, comme annoncé.

Aucun défaut bloquant trouvé dans ce script pour son critère de sortie CPU. Les rouges Chrome de la campagne de l’auteur sont conservés dans son État ; cette relecture de l’année ne les transforme pas en succès. Le diagnostic A2 traite séparément les échecs de manette et de reprise d’objet.
