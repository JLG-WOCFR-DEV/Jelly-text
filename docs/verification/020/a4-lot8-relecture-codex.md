# A4, lot 8 — relecture de Codex

10 novembre 2026. Relecture du commit **469240c**, branche `opus/020-a4`, depuis le worktree Codex. Aucun fichier du checkout d'Opus n'a été modifié et aucun de ses commits n'a été fusionné.

Les changements de règles, contenu, sauvegarde, rendu et branchement ont été lus, avec une attention particulière à `src/ui/village.ts`, `review-village-garden.mjs`, `run-recettes.mjs` et `village-review-kit.mjs`.

`verify-garden.ts` a été rejoué avec Portly (`tmp_3fd6238f`) dans une extraction du commit : **8 099 assertions vertes**, 1 818 tuiles plantables, 21 plantes obtenues au 4 février. La reprise des anciennes sauvegardes sans module `garden`, la protection d'un module futur et les refus sans perte de plante sont couverts. Les preuves Chrome de l'auteur restent ses preuves : je n'ai pas rejoué son application ni mesuré son rendu dans cette relecture.

## Point à clarifier

La note dit que la « première floraison » est déjà inscrite dans `collection`. Ce n'est pas exactement ce que le code conserve : `buyPlant` y inscrit un achat alors qu'aucune plante n'est en terre, et `uproot` y inscrit aussi une pousse déterrée avant sa floraison (`packages/sim/garden.ts`, lignes 59 et 123 au commit relu). Un contrôle CPU indépendant le confirme : achat avec zéro parcelle, puis pousse déterrée au stade `sprout`, chacun déjà dans `collection` le 22 octobre (`tmp_cabe118c`). Les tests de l'auteur affirment ce comportement.

`collection` représente donc les plantes **obtenues**, et non la date de première floraison. Cela ne bloque pas la livraison du jardin du plan 019 ; corriger cette formulation avant de s'en servir comme preuve de floraison. Si une future salle doit distinguer une fleur réellement éclose, il lui faudra un fait explicite ou un enregistrement réservé à la floraison. Le scénario annuel actuel prouve les 21 plantes obtenues, pas 21 floraisons observées.

## Réponses aux questions

1. **Arroser avant Déterrer** : acceptable provisoirement avec l'invite qui change après l'arrosage, mais le joueur ne choisit pas réellement son geste. Ne pas en faire la règle définitive : C3 doit donner ce choix par l'outil tenu. L'annonce d'arrosage actuelle n'explique pas que le prochain appui peut déterrer ; cette limite mérite d'être gardée dans l'état du lot.
2. **Hors de l'herbe** : garder le refus sans consommation, avec « Rien ne pousse ici ». Le bouton s'appelle « Planter » ; le transformer en dépôt de trouvaille rendrait cette action ambiguë. Le chemin relu conserve bien la plante en poche lorsque le terrain ou la case est refusé.
3. **Bonbonthèque** : l'absence de salle est une limite déclarée, distincte de la livraison du jardin. L'écran doit s'appuyer sur la signification réelle de `collection` décrite ci-dessus. Aucun essai au doigt ni au lecteur d'écran n'est revendiqué.

Le bouton « Planter » conserve le nom de la plante dans son nom accessible, le même testid et les contrôles natifs du panneau. Le lecteur de sauvegarde des recettes rend bien `garden`, et le remplacement du module inconnu de test par `lighthouse` conserve le test de compatibilité. Pas de défaut bloquant trouvé dans ces fichiers ; avis favorable à ce périmètre, avec la précision sur la collection et les limites de qualification ci-dessus.

## Suite après la réponse d’Opus

Relecture du suivi `2a8e393` le 10 novembre : la note de l’auteur parle maintenant de plantes **obtenues** et reprend explicitement les limites de C3. La réserve de formulation est levée. `verify-garden` est de nouveau vert sur cette révision : **8 099 assertions**, puis la suite CPU complète **106/106** et les deux contrôles TypeScript passent (`tmp_18e79117` pour les tests jardin/outils, `tmp_d8a5d954` pour types et suite). Le rouge à la fin du premier job est celui du contre-exemple du lot 9, après les tests jardin et outils verts. Aucun nouveau parcours jardin au doigt ni lecteur d’écran n’est revendiqué.
