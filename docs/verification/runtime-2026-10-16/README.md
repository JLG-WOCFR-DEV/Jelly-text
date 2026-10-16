# Extraction du runtime — 16 octobre 2026

## Implémenté

1. `runtime/explorer-session.ts` possède la transaction Explorer, ses touches, le contrôle physique, le retour, le suivi et les deltas de marche enregistrés. Les helpers publics de `explore-session.ts` restent en place. Première extraction : runtime de 940 à 840 lignes.
2. `runtime/canvas-diagnostics.ts` publie les mêmes attributs, statistiques, environnement et rapports. Le seuil de 45 images, les arrondis et les effacements sont conservés. Deuxième extraction : 758 lignes.
3. `runtime/replay.ts` possède la marche rejouée, le saut en attente, la saisie, les commandes de clip et les transports de lecture et de séquence PNG. Troisième extraction : **696 lignes**, soit **−25,3 %** par rapport aux 932 lignes du point de départ (−26,0 % depuis les 940 lignes après les deux nouveaux effets). Aucun compactage de lignes pour atteindre le seuil.

## Vérifié dans le navigateur

Après la première extraction, `scripts/review-climb.mjs` inchangé passe sur le serveur Portly 5273 (`tmp_76c0890b`). [Captures et mesures](explorer/review.json) : montée, rebord, saut, course clavier et pavé, exclusions, pause et interruption ; deux relectures sans écart. Captures de montée, rebord et saut relues visuellement. Les horodatages des captures interactives peuvent varier ; les assertions physiques et la double relecture restent identiques.

Après la deuxième extraction, `review-waves.mjs` inchangé : [14 étapes](diagnostics-waves/review.json), aucune erreur. Limite préexistante de `review-bath.mjs` : son bouton « Explorer » a été remplacé dans l’interface par « Incarner une mascotte » avant cette extraction. Le script du dépôt reste intact ; une copie temporaire remplaçant uniquement ce sélecteur passe les [six étapes du bain](diagnostics-bath-current/review.json), aucune erreur (`tmp_99f46cec`). Captures du bain, de la nage et du bond inspectées. Le passage strict du script historique ne peut donc pas être affirmé.

Après la troisième extraction (`tmp_d03e05f8`) : [recette escalade inchangée](replay/review.json), [vagues inchangées](final-waves/review.json) et [bain avec le sélecteur adapté en copie temporaire](final-bath/review.json), sans erreur navigateur. La double relecture conserve ses 2 400 échantillons sans écart. Rebord, relecture et vue de 390 px inspectés visuellement. Les scripts du dépôt n’ont pas été retouchés.

## Testé sur CPU

`verify-runtime.ts` : dix assertions directes sur la session avec un vrai corps physique et la vraie façade applicative. Admission, annulation et réadmission, commit de sortie, marche, saut consommé une fois, arrêt enregistré, récupération et mouvement réduit.

Première extraction : `npm run check` vert (`tmp_b9437add`), y compris TypeScript et compilation.

Deuxième extraction : 18 assertions directes au total, avec le contrat des diagnostics (précision, compteurs, suppression des champs absents et statistiques), puis `npm run check` vert (`tmp_db8bd52b`).

Troisième extraction : 27 assertions directes au total, dont les anciens clips sans course, saut consommé, arrêt, saisie, pause explicite, horloge de transport et cible absente. `npm run check` vert (`tmp_74c7102b`).
