# Lien de composition — lot 5, 18 octobre 2026

## Implémenté

`share-link.ts` encode le document par `encodeScene`, UTF-8, `CompressionStream("deflate-raw")`, puis base64url sans remplissage. Le lien utilise l'origine et le chemin courants, sans leurs paramètres. Au-delà de 16 000 caractères, le message prévu propose le fichier. La lecture borne la décompression à la limite du format de scène (2 Mo), puis passe par `decodeScene`. Un hash corrompu produit un message français et laisse l'application fonctionner. Aucun accès réseau du codec, aucune dépendance ni nouveau champ de document.

Studio → Fichier de composition contient désormais import, export et **Copier le lien**. La copie utilise le presse-papiers ; un refus révèle un champ en lecture seule, défilé à l'écran, focalisé et sélectionné. Le geste en cours doit être terminé pour copier le document validé.

Au démarrage, `main.ts` lance la validation du hash avant `readDraft`. Un port en mémoire transmet le résultat à Chrome ; aucun changement du runtime. La composition locale se charge normalement et une carte en verre demande le choix. **Ouvrir** appelle `loadScene`, annulable ; **Garder la mienne** garde le brouillon. Les deux choix retirent le hash par `history.replaceState`. Un lien reçu n'est jamais ouvert automatiquement. La carte contient la tabulation et masque les contrôles de fond aux interactions ; les indices attendent sa fermeture. Les URL corrompues n'ont pas d'action Ouvrir.

## Vérifié dans le navigateur

`node scripts/review-share-link.mjs http://127.0.0.1:5282/`, Chrome installé, `channel: 'chrome'`, `headless: false`.

- Chimère créée physiquement par la position du J ; copie dans le vrai presse-papiers avec permissions Playwright.
- Nouveau contexte au stockage vide : la carte apparaît, `data-grafts=0` avant le choix. Ouvrir donne `data-grafts=1` et retire le hash.
- L'annulation de « Charger une scène » revient à `data-grafts=0`.
- Nouveau démarrage sur le même lien avec ce brouillon local : Garder la mienne maintient `data-grafts=0` et retire le hash.
- Confirmation à 390 px : carte de 358 px, boutons d'au moins 44 px. Tab reste dans la carte.
- Presse-papiers volontairement refusé : champ en lecture seule, sélection complète et focus, entièrement visible dans le panneau.
- Hash corrompu : message, aucune action Ouvrir, fermeture propre et composition locale conservée.

Captures et mesures dans `review.json`. Le partage de fichiers natif et les annonces sont rejoués dans `partage-media/` et `annonces/`, en plus des cinq recettes historiques sous `regressions/`.

## Testé sur CPU

`verify-share-link.ts`, ajouté à `test` : 14 assertions. Aller-retour identique de tout le document avec chimère et nom accentué, absence de mutation, lien déterministe, alphabet base64url sans `=`, cinq hashes tronqués ou invalides refusés, vrai document de 128 objets dépassant la taille autorisée et message exact, aucun appel réseau. TypeScript et `npm run check` complets ; journaux `cpu.log` et `check.log`.

Mesure indicative du premier appel sur Node : lien de 945 caractères pour la scène de test, compression 13,60 ms, lecture 1,47 ms. Ce sont des mesures ponctuelles sur ce Mac, pas un benchmark de téléphone.

## Limites

La limite de 16 000 caractères est volontaire ; le fichier de composition reste disponible à côté. Les API natives de compression et de presse-papiers sont vérifiées dans le Chrome installé ; un navigateur qui ne prend pas en charge le codec reçoit un message. Aucun téléphone physique ni publication. La scène et ses réglages voyagent ; la progression et les préférences du joueur restent dans son navigateur. La validation des fichiers en lecture seule et les mesures finales sont conservées dans `final-scope.json`.

## Résultats finaux

Chrome 155.0.8059.82 : lien physique de 1001 caractères, chimère reçue (`data-grafts=1`), annulation (`data-grafts=0`), choix Garder vérifié, champ de repli entièrement visible. Confirmation mobile de 358 px. Aucune erreur JavaScript.

Le `check` final est vert, build de 2,69 s. Les cinq régressions sont vertes : ergonomie 50,8 s, jeu 15,8 s, salon/bassin 24,8 s, chimère 16,2 s, vidéo/chimère 17,8 s. Partage vidéo/PNG et accessibilité passent aussi sur la version finale.

Échantillon sur 2.01 s : 60.1 i/s, médiane 16.7 ms, p95 18.6 ms. Cadence mesurée avec Studio ouvert sur ce Mac ; aucun temps CPU/GPU isolé ni extrapolation à un téléphone.

Le contrôle final confirme tous les fichiers en lecture seule inchangés depuis `28dd437`. Il recoupe également le blocage du lot 3 sur les trois mascottes de Grosses vagues, en qualité Haute : aucune ne franchit 15 mm en 0,4 s sur douze secondes.

Poids de production observés :

- dist/assets/index-CfLaBtni.css                     46.17 kB │ gzip:   9.78 kB
- dist/assets/index-CCbBX0IH.js                   1,515.75 kB │ gzip: 453.59 kB
