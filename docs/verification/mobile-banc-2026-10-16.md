# Banc mobile prêt à mesurer — 16 octobre 2026

## Implémenté

Ouvrir **Réglages → Mesures**. Sur un écran étroit, ouvrir d’abord **Sections des réglages**, puis **Mesures**.

Le banc utilise trois scènes fixes : 1, 4 puis 8 lapins, dans le bassin en **Houle**, sans souvenirs de compagnons ni intervention manuelle. Chaque scène chauffe pendant 2 s, puis mesure pendant 60 s, soit environ 3 min 6 s plus la compilation. Le mouvement réduit suit la préférence du système et son état figure dans le rapport ; il ne faut pas comparer deux rapports ayant des préférences différentes.

Il mesure les intervalles réels entre callbacks d’image, conserve les images lentes et exporte médiane, p95, échantillons bruts, qualité demandée, changements de qualité effective, dimensions/DPR réels du canevas et informations WebGPU communiquées par le navigateur. Un temps de callback ne représente pas une durée GPU. L’export `jelly-mobile-mesures.json` est local ; aucune télémétrie ni requête d’envoi n’est ajoutée.

La composition et son instantané physique reviennent après réussite, erreur ou arrêt. Le changement d’onglet interrompt la mesure. Une mesure interrompue ne produit pas de rapport partiel. Terminer Incarner, un enregistrement ou une lecture avant de commencer.

Les réglages se ferment pendant le banc pour mesurer le canevas entier, puis se rouvrent avec les résultats. La progression reste visible dans la barre d’outils et **Annuler l’opération** permet d’arrêter sans attendre les trois étapes. Le budget de pixels de la qualité choisie s’applique avant la première mesure ; un DPR 2 reste possible en Éco si les dimensions du canevas tiennent dans son million de pixels.

## Ouvrir la version compilée en HTTPS sur le téléphone

1. Mettre le Mac et le téléphone sur le même réseau local, sans isolation des clients. Autoriser Node sur le réseau local si le pare-feu le demande.
2. Dans le dossier du projet, compiler avec Portly :

   ```sh
   portly status
   job_id="$(portly temp 'npm run build' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
   portly wait "$job_id"
   ```

3. Pour une séance bornée de 30 minutes :

   ```sh
   preview_id="$(portly temp 'npm run preview:https' --name jelly-mobile-https --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
   portly logs "$preview_id"
   ```

   Le serveur de développement existant reste sur 5273. Cet aperçu sert **`dist/`**, sur **5274**, avec écoute sur le réseau local. Utiliser l’URL `Network` affichée, par exemple `https://192.168.1.159:5274/` lors de la recette. L’adresse peut changer. `localhost` sur le téléphone désigne le téléphone.

4. Le script crée `.certs/cert.pem`, `.certs/key.pem` et le certificat public transférable **`.certs/jelly-text.cer`**. Il inclut les adresses IPv4 locales dans les SAN et renouvelle le certificat si elles changent. Transférer seulement `jelly-text.cer` au téléphone (AirDrop, câble ou partage de fichier). La clé privée reste sur le Mac. Après un renouvellement, réinstaller le certificat public.
5. **iPhone/iPad** : ouvrir le certificat, installer le profil proposé dans Réglages, puis activer sa confiance SSL/TLS dans **Réglages → Général → Informations → Réglages de confiance des certificats**. Une installation manuelle ne suffit pas à lui accorder la confiance TLS. [Procédure Apple](https://support.apple.com/fr-fr/102390).
6. **Android** : rechercher **Installer un certificat** dans les réglages de sécurité, généralement **Sécurité et confidentialité → Autres paramètres de sécurité → Chiffrement et identifiants**. Installer le fichier comme certificat d’autorité **CA** destiné à la navigation ; les intitulés varient selon le fabricant. Le téléphone peut demander le code de verrouillage. [Gestion des certificats Google/Pixel](https://support.google.com/pixelphone/answer/2844832?hl=fr).
7. Ouvrir l’URL HTTPS dans le navigateur du téléphone. La connexion doit être approuvée sans alerte persistante. Si WebGPU reste indisponible ou si la page de secours apparaît, noter l’appareil, le navigateur et ce message : ce n’est pas une mesure à zéro image/s. Ne pas utiliser une simple exception de certificat comme preuve que le contexte WebGPU est correctement configuré.
8. Après la séance, `portly stop "$preview_id"`. Le travail courant sur 5273 reste disponible. On peut retirer le certificat local du téléphone après les essais.

## Recette sur appareil réel — à faire par le propriétaire

Téléphone posé, orientation portrait, luminosité stable, aucun autre onglet actif, économie d’énergie désactivée pour la mesure de référence. Noter modèle, OS, navigateur, état de charge et sensation de chauffe. Laisser refroidir entre deux bancs.

Choisir **Équilibré**, lancer les trois mesures, ne plus toucher à la scène et exporter le JSON. Refaire le protocole en **Éco** si une étape ne tient pas **30 images/s**, avec **médiane et p95 ≤ 33,3 ms**. En Auto, conserver aussi ses transitions : la mention « Auto » seule ne décrit pas la qualité réellement mesurée. Si huit personnages dépassent encore ce plafond en Éco, noter l’échec et réduire le nombre de personnages pour cet appareil ; ne pas diminuer le pas physique pour embellir les chiffres.

| Appareil / OS / navigateur | Qualité demandée → effective | Personnages | Médiane (ms) | p95 (ms) | ≥ 30 i/s | Chauffe / remarques | JSON |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | 1 | | | | | |
| | | 4 | | | | | |
| | | 8 | | | | | |

## Vérifié dans le navigateur

La recette fonctionnelle sert la distribution compilée par Portly en HTTPS sur l’adresse LAN ; la validation du certificat avec `curl --cacert` passe, avec SAN `localhost`, `127.0.0.1` et l’adresse locale du Mac. La navigation, l’annulation, le protocole complet, l’export et la restauration sont couverts par `scripts/review-mobile-measurements.mjs` à **390 × 844, DPR 2**. Les preuves et le résultat du passage final sont conservés dans [le répertoire de recette](mobile-banc-2026-10-16/).

Passage final **vert**, Portly `tmp_7c250ad6`, aperçu `tmp_c758bbad`. Les intervalles mesurés durent **60 000,2 / 60 016,4 / 60 034,5 ms** pour 1 / 4 / 8 personnages, avec 3 512 / 3 380 / 2 626 échantillons. Le canevas pendant le banc fait **390 × 611 à DPR 2** ; la vérification Éco contrôle son budget réel, sans exiger une baisse arbitraire de DPR. L’arrêt global et la fin normale restaurent nombre de corps, temps, pause et pose observée. Le JSON téléchargé est valide, le panneau se rouvre et aucun débordement horizontal, aucune erreur JavaScript ni requête externe n’est relevé. Nouvelle validation TLS : HTTP 200, Portly `tmp_8071b713`.

Ce navigateur tourne sur le desktop : ses temps ne qualifient **aucun téléphone**. L’installation du certificat et les essais iPhone/Android restent à faire sur appareil réel.

## Testé sur CPU

`verify-mobile-measurements.ts` : 21 assertions sur l’ordre, les 60 s, les 2 s de chauffe, les scènes répétables, les intervalles lents, les changements de qualité, le JSON versionné, les interruptions et les contrôles du panneau avec un DOM doublé. Aucun chiffre CPU n’est présenté comme une mesure de téléphone.

`npm run check` complet est vert (Portly `tmp_07fe2ef4`), compilation et vérification de la distribution comprises. `src/runtime.ts` compte finalement **694 lignes**, contre 932 au départ (−25,5 %), après ajout du raccordement du banc.
