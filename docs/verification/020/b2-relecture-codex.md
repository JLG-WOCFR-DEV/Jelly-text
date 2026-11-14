# B2 — relecture de Codex

14 novembre 2026. Relecture de `c2deacf` sur `56efd24` (`opus/020-c3`, qui contient B1, B2 et la règle C3). Branche : `codex/020-relectures-vague2`. Serveur propre au worktree, port 5274.

## Avis et preuves

**Avis favorable**, avec les limites de preuve conservées. Les captures natives comparées montrent la ville, l’île et le téléphone à plat puis courbés, sans flottement manifeste ; elles ne mesurent pas cinq millimètres. Types ×2, 121 tests CPU, build et garde du dist verts ; `verify-world-bend` : 95 assertions. Log complet : `artifacts/020/relectures-vague2/cpu.log`. Aucun changement du rendu dans cette relecture.

Le découpage interpole les attributs, conserve les groupes et travaille dans les coordonnées monde du placement. Pour les faces découpées, la borne de 0,5 mm suit de `0,2 × (0,1 / 2)²`. L'audit recoupe la longueur des faces et les matières présentes ; ce n'est pas une mesure photographique de l'écart au sol à trois mètres.

Les huit ciblées passent au premier essai (GPU 54–66 %), puis **27/27 village au premier essai**, sans erreur JavaScript ni WebGPU/shader/validation. GPU du lanceur : 44–81 % ; relevé au démarrage de chaque recette enfant : 0 %. Les deux relevés sont conservés séparément. Le code servi est resté `56efd24` pendant tout le passage. [Résultats de Codex](relectures-vague2-resultats-codex.json) ; captures et journaux : `artifacts/020/relectures-vague2/`.

La ciblée relève 74 à 75 matières suivant le lieu, aucune manquante, 34 206 triangles ajoutés et une borne calculée de 0,500005 mm (arrondi float des bandes). La sonde de B1 garde les deux tours à 100 %.

Cadence sur cette base C3 qui contient B2 : **9/9**, médiane 16,7 ms, p95 18,2–18,3 ms, seuil 20 ms tenu ; GPU du lanceur 3 %, de la recette 0 % au départ. Pas de comparaison relative contrôlée avant/après B2, ni de mesure de cadence du jeu courbé.

## Réponses aux quatre questions

1. **Force 0,2 : garder.** Les paires natives ville/île et téléphone montrent l’horizon abaissé sans raccord au sol qui saute aux yeux. Ce constat visuel ne mesure pas cinq millimètres. Je garderais cette constante pour l'itération de vague 2, avec ses limites documentées sur les étiquettes et le regard vers le pointeur.
2. **Recompter les tuiles.** Ne pas rapprocher automatiquement la caméra : les tuiles à l'horizon sont écrasées, tandis que la largeur jouable près du joueur compte pour lire les gestes. Garder le cadrage mesuré à plat et annoncer la profondeur visible de 14,7 tuiles courbées comme une différence réelle.
3. **Étiquettes.** Oui pour les points projetés dans le monde. Les poches C2 sont une grille d'écran. Pour C4 et l'invite d'action, je reprends la projection avec `y - worldBend.drop(z)` dans `village-session.ts`, puis la borne au viewport. Le regard de la mascotte reste un sujet distinct dans la zone d'Opus.
4. **Point d'accroche de three.** Dans la version locale, les sprites et points spécialisent `setupPositionView`, puis passent par `setupModelViewProjection` ; la propriété propre n'est donc pas ignorée par ces classes. Les lignes épaisses passent aussi par la projection commune. Une matière avec son propre `vertexNode` complet contournerait ce chemin ; aucune matière dessinée du village n'en fournit aujourd'hui. Une matière transmissive ayant déjà un `positionNode` ne serait pas composée automatiquement : l'audit la signale comme manquante. Je garderais cette garde plutôt qu'une promesse universelle sur de futures matières.

## Portée de la cadence

Les résultats de `village-performance` portent sur l'éditeur, courbure nulle. Ils couvrent le coût partagé des matières et du découpage. La cadence du jeu avec courbure active et objets ramenés dans le champ reste non mesurée par cette recette.
