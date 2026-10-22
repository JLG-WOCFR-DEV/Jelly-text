# V7 — La vie du village

Marché le dimanche, étal et deux articles de plus. Fête un jour sur sept environ : 90 lucioles, trois habitants jusqu'à minuit (deux et 15 lucioles en Éco). Concours de pêche annoncé un samedi sur deux. Les événements entrent dans les dialogues et les lettres. Les lettres et la boutique diffusent désormais des recettes variées ; le contexte de dernière trouvaille de V3 est raccordé.

Pluie de 96 vermicelles et parasols en gaufrette, supprimés en Éco et mouvement réduit. Courte phrase d'ambiance selon l'heure, synthétisée sur la voix existante, sans fichier audio, volume réglable. Aucune note avant une interaction ; silence en pause, onglet caché et hors direct. Muet par défaut en mouvement réduit.

## Vérifications

`npm run check` vert via Portly : `check.log`. Test annuel des événements, dates, fréquence, stock, population de fête, réduction des effets. Test réel des ensembles de lucioles : 45, 44 après capture, 89 en fête, 14 en Éco, 15 au jour suivant. Synthèse muette et cadence testées sur CPU. Les tests historiques restent inchangés et verts.

Chrome installé visible, horloges natives, `chrome/` : marché du 25 octobre, fête du 29 octobre à 23 h, pluie du 12 novembre, suppression immédiate avec mouvement réduit. Quatre captures, aucune erreur JavaScript. Trois habitants et 90 lucioles confirmés avant et après 30 secondes de mesure. Les dates sont choisies par la logique réelle.

## Blocage

**Budget de fête non atteint : p95 32,6 ms, médiane 16,7 ms**, 1683 frames, qualité Équilibrée, charge `{ 6.01 5.75 8.07 }` (moyenne cinq minutes 5,75). L'assertion ≤ 20 ms reste active ; la recette et donc l'ensemble village restent rouges sur ce critère. À traiter dans V8, sans augmenter le nombre d'habitants ni toucher aux moteurs. Le concours est une invitation, sans classement ; l'étal est visuel, sans nouveau solide. Nouveaux actifs binaires : **0 octet**.
