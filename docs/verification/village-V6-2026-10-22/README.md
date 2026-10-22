# V6 — Petites activités

Secousse quotidienne de chaque arbre, déformation graphique de la couronne sur le temps de simulation, 1 à 3 boules au sol. Les UV et les cartes de lumière cuite sont conservés. Canne, filet et pelle disposent de recettes de départ, y compris pour les sauvegardes antérieures.

Pêche face à une berge sèche : bouchon, ombre et dérive dans le sens du bief, délai déterministe de 1,5 à 4 secondes, fenêtre de 0,5 seconde ou 1 seconde avec « Moins de réflexes ». Une prise ne peut être payée deux fois. Les lucioles ciblées sont celles de l'essaim existant : capture dans les poches et disparition des deux instances, retour le lendemain. Éclat et trésor quotidien à la pelle. Les objets jetés des autres sortes ont désormais un jeton visible.

## Vérifications

Portly, `npm run check` vert dans `check-final.log`. **165 assertions** d'activités : graines, délais, fenêtres, paiement unique, secousse unique, nuit seulement, poches pleines sans disparition et trésor unique. Navigation CPU inchangée : 60 secondes, joueur et trois habitants, aucun replacement ni eau.

Chrome installé visible : `valide/`, cinq captures, aucune erreur JavaScript. Le 23 octobre simulé : arbre secoué, prise réelle à l'intérieur de la fenêtre, seconde prise volontairement ratée, luciole attrapée à 23 h, trésor déterré. Outils de la fixture préchargés ; toutes les récompenses sont obtenues par les actions normales. Les trajets entre activités sont placés via Studio, le plein parcours continu reste ouvert en V1.

## Limites

Les boules tombées et les objets jetés sont conservés seulement dans la session, comme les trouvailles libres de V1. Recharger avant de les ramasser ne rembourse pas la secousse du jour : persistance de ces chutes à compléter. Pas de nouvelle interaction physique. Nouveaux actifs binaires : **0 octet**. Cadence indicative finale nocturne : p95 environ **18,6 ms**, médiane **16,7 ms** ; la qualification Auto à trois de V2 reste ouverte.
