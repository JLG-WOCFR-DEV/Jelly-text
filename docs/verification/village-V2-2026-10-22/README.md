# V2 — Les habitants se promènent

Grille de 4 cm, A* à huit directions, ponts franchissables et lettres évitées quand une autre route existe. Les clôtures restent des obstacles. Les six portes sont reliées à la place ; une phase de grille de (1 cm, 3 cm) conserve les passages réels des portillons. Emploi du temps déterministe, trois habitants au plus, deux en Éco. Le pilote utilise les commandes de marche existantes, recalcule après blocage et réserve le replacement à trois échecs consécutifs.

Les positions des habitants passifs restent dans la simulation, sans réécrire leurs portes dans la composition. Pause pendant un dialogue et les opérations hors direct. Aucun moteur, SDF ou fichier physique protégé modifié.

## Vérification

`npm run check` vert via Portly : `check-livre.log`. Navigation : **3120 assertions**, dont 60 secondes de vraie physique CPU avec le joueur et trois habitants, aucun séjour dans l'eau et **aucun replacement**. Distances parcourues : Guimauve 1,884 m, Praline 3,021 m, Berlingot 1,170 m. Emploi du temps : **1488 assertions**.

Chrome installé visible : `horloge-native/`, trois minutes à 10 h puis trois minutes à 23 h, captures et rapport. Seule la date est simulée : performance, temporisateurs et animation restent natifs. Les tentatives antérieures utilisant `page.clock` ne constituent pas une mesure de performance qualifiée. Les diagnostics et échecs sont conservés, sans affaiblissement des assertions.

## Blocages

La recette native échoue sur la qualification à trois : Auto a basculé à deux habitants. p95 **18,7 ms le jour à deux**, **18,6 ms la nuit à zéro** ; ces valeurs ne valident pas le budget demandé. Charge système consignée dans `horloge-native/review.json`. Le contrôle de population reste strict dans la recette et dans l'ensemble village.

Les transitions d'horaire masquent les habitants directement ; trajet final jusqu'à la porte et animation d'échelle/fondu restent à faire. Cette tranche est saine mais V2 n'est pas entièrement accepté. Nouveaux actifs binaires : **0 octet**. Pas de nouvelle interaction physique requise.
