# C3, la règle — relecture de Codex

14 novembre 2026, `da2ac60` et état `56efd24` sur `opus/020-c3`. Branche : `codex/020-relectures-vague2`, partie de cette tête. Port 5274, sans changement du code servi pendant les recettes.

## Avis et vérifications

**Avis favorable pour la règle, la migration et les gestes vérifiés.** Types ×2, 121 tests CPU, build et garde du dist verts. `verify-tools` : 125 assertions. Migration de l'enveloppe et validation de l'état relues : l'usure de la version 1 est conservée, la main s'ouvre vide ; un ancien build se protège devant le module version 2. La validation lâche un outil absent et conserve le second exemplaire quand il en reste.

La recherche du geste est mémorisée par appel de `chooseDeed`. Prendre l'outil ne déclenche pas un geste ; le geste enveloppe l'action qui l'utilise. Sous Mouvement réduit, le geste est compté avec une pose immobile.

Les huit ciblées passent au premier essai (GPU 54–66 %), puis **27/27 village au premier essai**, sans erreur JavaScript ni WebGPU/shader/validation. GPU du lanceur : 44–81 % ; relevé au démarrage de chaque recette enfant : 0 %. Les deux relevés sont conservés séparément. Le code servi est resté `56efd24` pendant tout le passage. [Résultats de Codex](relectures-vague2-resultats-codex.json) ; captures et journaux : `artifacts/020/relectures-vague2/`.

`village-activities`, `-frost`, `-herbarium`, `-tools` et `-hand` sont vertes en ciblées puis dans la suite ; verger et jardin passent dans la suite. Le salon laisse bien prendre la canne avant la pêche dans les deux promenades. La main est retrouvée en version 2 après rechargement ; les quatre poses sont visibles, et la pose réduite est immobile. Captures ouvertes : canne et pelle au repos, filet et arrosoir pendant le geste.

`village-tabs` passe seule puis dans la suite. **Le blocage de chargement ancien reste ouvert** : aucune correction ne découle de ces deux succès. Les crochets de la recette de main vérifient les poses, pas les commandes de la future roue. La cadence de la règle en jeu reste non mesurée ; les neuf mesures vertes concernent l’éditeur (voir B2).

## Réponses

1. **Mains nues avant le changement d'outil : garder.** Secouer sans devoir changer de main est cohérent. Il faut néanmoins pouvoir choisir explicitement le filet près d'un fruitier : c'est précisément l'accès que la roue doit donner, plutôt que de modifier discrètement la priorité de la règle.
2. **Sauvegarde version 1 : garder les mains vides.** Elle ne contient aucune intention d'outil tenu. Deviner un outil depuis l'ordre des poches introduirait un changement de comportement arbitraire. L'invite « Prendre » permet de démarrer et la roue rendra le choix direct.
3. **Crochets d'écriture : remplacer l'usage `holdTool` des recettes par la vraie roue dès sa livraison.** Les champs de lecture sont utiles aux preuves. `swingTool` teste une pose rendue indépendamment d'une cible mouvante ; il peut rester comme sonde de développement déclarée, sans servir de preuve que le joueur a accompli une action. Les recettes d'activités doivent continuer de vérifier les vrais gestes. La recette de roue utilisera uniquement clavier, manette et doigt pour changer la main, jamais `dataset.holdTool`.

## Suite Codex

La session expose le bon contrat pour C2 et la roue : `tools()` et `holdTool(id | null)`. Les poches appelleront la même règle pour Tenir/Ranger et afficheront `toolLeft`/`durability`. La roue proposera aussi les mains vides. Les changements de C3 dans `village-session.ts` sont repris depuis cette branche, sans restaurer l'ancienne version de C1.
