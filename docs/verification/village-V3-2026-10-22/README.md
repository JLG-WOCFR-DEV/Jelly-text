# V3 — Conversations et courrier

Bulle ancrée à l'habitant, nom et cinq cœurs, choix au clavier et au doigt. Pendant la conversation les habitants s'arrêtent ; l'interlocuteur se tourne vers le joueur. Six jeux de trente répliques, compteur quotidien sans répétition, contextes d'heure, amitié, demande, chimère et eau. Les contextes « trouvaille récente » et événement sont disponibles dans la logique ; leur raccordement reste à compléter avec V7.

Parler donne un cœur une fois par jour, offrir davantage selon le goût. Trois cœurs donnent une recette, cinq une photo. Les cadeaux excédentaires attendent au courrier. Demande quotidienne de Réglisse et parfois Guimauve, paiement unique, une lettre par jour au plus. Boîte aux lettres et collision post existante devant la halle ; accès au courrier également dans le bandeau.

## Vérifications

Portly : `npm run check`, vert dans `check-livre.log`. **26 assertions** propres au dialogue : trente répliques uniques par personnalité, consommation atomique, demande et récompense uniques, paliers d'amitié, migration et récupération des cadeaux après poches pleines.

Chrome installé visible, horloges d'animation natives : `recette/`, sans erreur JavaScript. Parler à Guimauve par Entrée, accepter chez Réglisse, ramasser trois berlingots par E, offrir et recevoir **60 pépites et la recette du lampadaire**, puis lire la lettre du lendemain. Quatre captures. Les départs sont placés via Studio ; aucune récompense n'est injectée. Fixture déterministe du 3 octobre pour avoir les deux habitants dehors et les trois berlingots.

## Limites

Le courrier est vérifié depuis le bandeau : le déplacement Studio vers la boîte a échoué dans les tentatives précédentes conservées ; l'approche physique de la boîte reste à qualifier. Le plein parcours continu au clavier demeure le blocage de V1. Pas de mesure qualifiée à trois habitants dans cette recette fonctionnelle en qualité Équilibrée ; budget V2 toujours ouvert. Nouveaux actifs binaires : **0 octet**. Aucun fichier protégé modifié.
