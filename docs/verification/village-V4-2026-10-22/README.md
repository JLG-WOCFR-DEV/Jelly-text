# V4 — Pépites, vente et boutique

Comptoir de la pâtisserie, confirmation pour une pile entière, objet du jour à +20 %. Boulangerie : quatre objets et une recette déterministes par jour, exemplaire unique de chaque référence, confirmation au-delà de 500 pépites. Le bandeau réagit au changement du solde, sans animation en mouvement réduit.

## Vérifications

Portly : `npm run check`, vert dans `check.log`. **14 assertions** d'économie. Simulation CPU de sept visites moyennes : revenus 168, 164, 164, 164, 164, 164, 184, soit **1172 pépites**. Un banc coûte 80, les objets rares 800 à 950 ; une visite achète un petit objet, plusieurs visites un objet rare. Achats insuffisants atomiques, stock limité, bonus et marché vérifiés.

Chrome installé visible : `valide/`, aucune erreur JavaScript. Vente réelle des dix cristaux de la fixture, achat du banc, rechargement : banc présent, solde **0 pépite** conservé. Trois captures. Le premier essai lisait le solde avant la frame suivante ; la recette attend maintenant le rendu de l'interface, sans changer l'attendu.

Nouveaux actifs binaires : **0 octet**. Trois habitants présents en Équilibrée ; cadence indicative p95 **18,5 ms**, médiane **16,7 ms**, sur deux secondes après le parcours. Ce n'est pas la qualification Auto de trois minutes : blocage V2 maintenu. Aucun fichier protégé modifié. Le banc devient installable dans V5 ; la recette vend des trouvailles légitimes préchargées dans la fixture, sans injecter de pépites ou d'achat.
