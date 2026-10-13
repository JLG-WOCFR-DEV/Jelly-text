# Huit personnages en mouvement — 25 septembre 2026

## Résultat

La reconstruction des peaux isolées coûtait 5,3 ms CPU par image dans le scénario de huit rebonds continus. Elle coûte désormais 1,4 ms en médiane sur la même machine. Le total CPU mesuré passe de 8,6 à 5,0 ms, soit environ 42 % de moins. La cadence reste proche de 60 Hz ; ce résultat fournit de la marge CPU, pas une accélération de 42 % du nombre d’images affichées.

## Changement

`MascotSurfaces` sépare désormais la forme de cage, la pose affine et les paramètres optiques. Les positions locales déformées et leurs normales sont conservées tant que la taille, l’échelle, le slurp ou les valeurs de cage ne changent pas. Translation, yaw et squash transforment ces données directement. Les normales utilisent la matrice inverse transposée, puis le raccord existant aux pôles et à la couture.

La comparaison de cage porte sur ses valeurs, car la physique modifie les déplacements en place. Une prise déclenche donc toujours le vrai recalcul. Un changement de couleur ne réécrit pas les positions. Les sommets restent en coordonnées monde et le mesh garde une matrice identité : le moteur de transmission ne doit pas appliquer une seconde fois une échelle à l’épaisseur optique.

Coût mémoire supplémentaire : deux tableaux CPU de 3 185 × 3 floats, soit **76 440 octets par peau / 611 520 octets pour huit**. Ils sont libérés avec la peau par le ramasse-miettes. Les attributs et buffers GPU applicatifs ne grossissent pas : 79 776 784 octets pour huit peaux, hors mémoire interne du renderer. Ce lot n’est pas un test d’endurance mémoire.

## Protocole reproductible

Page de développement : `/scripts/review-crowd.html`, via le serveur Portly Jelly Text/dev. Elle n’est pas une entrée du build de production. Elle assemble les composants de production : EngineHost, physique interactive, surfaces, visages, bulles, sol, éclairage, ombres, caustiques et composition. Elle ne monte pas les menus et le contrôleur de commandes de l’application.

Chaque passage dure 18 secondes : 3 secondes de préchauffage puis 15 secondes mesurées. Chaque corps rebondit après son retour au sol, avec l’impulsion existante. Les huit corps restent actifs sur toute la fenêtre et les surfaces changent à chaque image. 280 impulsions par passage, préchauffage compris. Aucune durée physique écartée observée. Aucun échantillon lent n’est retiré de la mesure.

Machine locale, adaptateur Apple Metal 3, Chromium intégré. Taille de rendu logique verrouillée à 960 × 540, DPR imposé 1 ou 2. Le DPR 2 produit 1920 × 1080 pixels ; il simule une charge de pixels supérieure sur ce GPU, **pas un appareil mobile**. Profil Élevé, caustiques à 1024 px, 96 bulles. Les temps CPU mesurent soumission et calcul JavaScript, jamais le temps d’exécution GPU.

| Passage | Échantillons | Cadence médiane / p95 | CPU peau médiane / p95 | CPU total médiane / p95 |
| --- | ---: | ---: | ---: | ---: |
| Avant, 8 isolées, DPR 1 | 901 | 16,7 / 16,8 ms | 5,3 / 5,5 ms | 8,6 / 9,1 ms |
| Après, 8 isolées, DPR 1 | 901 | 16,7 / 17,1 ms | 1,4 / 1,7 ms | 5,0 / 5,9 ms |
| Après, 8 isolées, DPR 2 | 901 | 16,7 / 17,1 ms | 1,3 / 1,6 ms | 5,0 / 5,7 ms |
| Après, 4 paires en contact, DPR 1 | 900 | 16,7 / 17,1 ms | 0,3 / 0,4 ms¹ | 3,5 / 4,2 ms |

¹ En contact, le maillage commun est calculé sur GPU : le chiffre CPU de soumission n’est pas comparable au calcul CPU de la peau isolée. Jusqu’à 240 briques actives, pool de 77 670 448 octets, aucun dépassement. Une image à 33,3 ms dans ce passage est conservée. Ce test ne couvre pas toutes les grandes fusions proches du plafond de 384 briques.

Les visages occupent désormais environ 1,7 ms CPU en médiane pour huit personnages. Les bulles mesurent au plus 0,1 ms au p95 : ce relevé ne justifie pas de complexifier leur mise à jour.

## Validation

- Test avant correction : 30 recalculs de normales sur 30 poses de rebond, au lieu de zéro attendu (`tmp_9932f855`).
- Test après correction : zéro recalcul sous pose affine, puis recalcul dès qu’un déplacement de cage est modifié en place.
- Comparaison différentielle contre le calcul intégral antérieur, sur chaque sommet : tailles 0,5 / 1 / 2, squash 0,42 / 0,55 / 1 / 1,4, yaw 0,73, cage cisaillée. Écart de position inférieur à 10⁻⁷ m, écart vectoriel des normales inférieur à 0,001, coutures et pôles inclus.
- `npm run check` réussi via Portly (`tmp_a8296107`) : tests, TypeScript, build, assets. Avertissement existant sur la taille du bundle. Après clarification des unités du rapport de développement, typecheck supplémentaire.
- WebGPU réel : les trois scénarios après correction, aucune erreur ou alerte console. Dans l’app : malaxage, relâchement, joie/impact et Annuler, sans transaction bloquée ni défaut visuel constaté.

![Quatre paires après le scénario de contact](/Volumes/Dev/Code/Jelly-text/artifacts/audit-2026-09-25/crowd-pairs.png)

Preuves : `artifacts/audit-2026-09-25/crowd-metrics.json`, `crowd-pairs.png`, `crowd-app-gesture.json`, `crowd-check.log`. Les premières mesures JSON précèdent le renommage des statistiques de comptage : les champs `activeBodies.*Ms` y sont des nombres de corps, malgré leur ancien suffixe ; la page corrige désormais ces noms.

Les réglages optiques et le visage ne changent pas dans ce lot. L’optimisation concerne les peaux isolées ; le calcul des fusions GPU reste inchangé. Les tests comparatifs sont locaux, sans protocole multi-machines ni étude thermique longue.
