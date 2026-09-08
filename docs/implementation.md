# État d’implémentation — 8 septembre 2026

Base : `c45ae0c`. Branche de travail : `codex/core-c00-foundations`.

Application locale : http://localhost:5273, serveur Portly enregistré `Jelly Text/dev`. Les changements sont dans le répertoire de travail ; aucun commit de livraison n’a été créé.

Cette livraison implémente les fondations et une interface de référence pour les exercer. Elle ne constitue pas une validation automatique des 164 points de la roadmap. Les critères de laboratoire, de rendu et de finition produit restent des portes de sortie mesurables ; leur état figure ci-dessous. La référence jelly open source d’origine n’a pas été identifiée : la fidélité à cette référence n’est pas déclarée validée.

## Ce qui est intégré

| Lot | Implémentation | Qualification et limites |
| --- | --- | --- |
| C00 | Fixtures déterministes, métriques CPU/GPU distinctes, phases préparation/simulation/pause, export JSON, scénarios | Les horodatages GPU manquants restent absents. Les compilations sont préparées avant les mesures A/B. La somme des buffers n’inclut pas toute la mémoire GPU. |
| C01 | Façade typée, commandes validées, capacités, registre, mock, erreurs, abonnements supprimables | 109 assertions de contrat ; pas d’import physique/rendu depuis les panneaux. |
| C02 | Chemin unique de saisie, IME/collage/répétitions, suppression unique, sélection persistante, Escape et annulation des gestes | Tests d’événements et intégration avec le vrai moteur physique. Saisie de `JELLY AAAA ÉTÉ` observée : 12 glyphes. |
| C03 | Champ, normales, couleur, absorption, épaisseur et Marching Cubes GPU ; dessin indirect ; briques de taille constante et régions anciennes/nouvelles invalidées | 2 418 points CPU/GPU comparés sur 13 scènes ; erreur de distance maximale ≈7,11×10⁻⁹ m, joint de brique identique. Aucun rapatriement complet des sommets par frame. La résolution fixe actuelle reste visible sur les grandes courbes. |
| C04 | Cage réduite XPBD, contacts sur surfaces, fusion locale, modes off/contact/slow, rupture physique et hystérésis | Tests 30/60/120 Hz, vrai pont, volumes/cages finis, repos stable ; manipulation réelle des deux O avec trous conservés. La cage préserve un volume approximatif, pas une simulation volumique exacte des glyphes. |
| C05 | Lumière commune au matériau/caustiques ; capture entrée/sortie depuis la lampe ; réfraction bornée vers le sol ; absorption linéaire ; épaisseur GPU ; bloom réduit ; ombre directionnelle légère | Cause du noircissement corrigée : collision entre attribut normal vec3 et lecture d’épaisseur vec4. Modèle optique à trajet borné, sans multiples rebonds ni réfraction exacte dans toutes les concavités. Calibration artistique approfondie encore ouverte. |
| C06 | Qualité de rendu Auto/Éco/Équilibré/Élevé ; hystérésis ; arrêt des reconstructions au repos ; reprise sans rattrapage violent ; nettoyage explicite ; écran de relance depuis document | Les deltas supérieurs à 500 ms mettent explicitement en pause. Le labo attend la fin du travail soumis pour borner la file GPU. Repos de surface observé à zéro brique sale. Les resets sont vérifiés séparément avec les compteurs Three ; perte réelle du périphérique encore à qualifier. |
| C07 | MLS-MPM GPU, lois Gelée/Sirop par objet, grille bornée, particules déterministes, reconstruction et rendu partagés, interactions, détection d’instabilité, profils explicites | Trois smokes GPU sur blob passent après contact (détails dans laboratory.md). Trois lettres Standard existent réellement ; l’objectif 30 fps n’est pas encore validé. Personnalisé/Bonbon/Slime sont refusés avant destruction de la scène. |
| C08 | Runner successif ABBAAB, 5 s de stabilisation, 30 s par passage, trois répétitions, viewport/DPR/qualité fixes, mesures différées rattachées à leur frame, images et erreurs réelles | Le résultat incomplet reste explicite ; aucune mesure manquante interpolée. Seuil de protection à 500 ms par image, interruption et destruction contrôlées. Voir les résultats de recette ci-dessous. |
| C09 | Brouillon texte, paramètres géométriques, caractères français, sélection multiple, duplication/suppression/alignement, historique physique, format v1, bibliothèque IndexedDB, export PNG | Sauvegarde accentuée et rechargement observés ; tests imports invalides/versions/quota. PNG réels 1080² et 2160×1215 vérifiés. Vitesses instantanées non sérialisées dans la bibliothèque. |
| C10 | Enregistrement document+intentions et cibles explicites, horloge indépendante, fréquence bornée, relecture, pause/arrêt, capture par pas exact, ZIP PNG+manifeste, annulation, budget 256 Mio | Lecture/pause/arrêt testés dans le navigateur ; intégrité ZIP vérifiée par parseur indépendant. Pas de conteneur vidéo, de seek interactif arbitraire ni de preset qualifié comme boucle parfaite. |

## Défauts identifiés et corrigés pendant l’intégration

1. La saisie rejetait les caractères identiques rapprochés ; le filtre temporel a été supprimé au profit d’un propriétaire unique des événements.
2. La suppression était gérée deux fois ; l’édition de champ et la suppression de scène ont des contextes séparés.
3. Le pont visible empêchait sa propre rupture ; le rayon physique du col et l’endommagement sont désormais indépendants de l’affichage.
4. Le drag reprenait le maillage CPU ; champ et surface utilisent maintenant le même parcours GPU au repos et pendant le geste.
5. L’épaisseur récupérait une quatrième composante absente du normal vec3, donc une valeur de 1 m ; l’épaisseur utilise maintenant `jellyAtten.w`, déclaré vec4 partout.
6. Le premier laboratoire s’effondrait au contact (déterminant ≈0,122 au pas 83 à 1/240 s). La résistance à la compression et le pas stable ont été corrigés, sans abaisser le seuil de détection.
7. Le rendu d’export réutilisait le cache d’une frame de ratio différent. Les passes sont mises à jour par rendu, y compris lorsque plusieurs captures surviennent entre deux RAF. Une sphère reste circulaire dans le PNG carré.
8. Le ZIP oubliait ses en-têtes/répertoire dans son budget. Le plafond inclut désormais la totalité de l’archive, y compris le manifeste.
9. Pause de lecture attendait derrière la lecture ; le contrôle est maintenant un événement de transport qui contourne correctement la file occupée.
10. Les statistiques en pause amélioraient artificiellement les moyennes de simulation ; elles sont comptées séparément. La collecte détaillée s’active dans Mesures ou par URL, sans sérialisation continue dans un panneau masqué.
11. Three r185 ne libérait que les attributs utilisés par la première passe (souvent l’ombre). Chaque reset retenait trois grands tableaux (56,6 Mo) et le buffer indirect ; leur propriétaire libère désormais explicitement tous les attributs et les registres associés.
12. Les passes de rendu conservaient aussi leurs uniforms et leurs abonnements aux matériaux. Le nettoyage passe désormais par la destruction des RenderObject appartenant à la surface, sans toucher aux autres objets partageant un matériau ou un groupe uniforme.
13. Les interruptions du benchmark perdaient leur pire frame avant arrêt. Le rapport conserve maintenant la durée fautive et le motif, sans inventer de temps CPU/GPU pour une frame non exécutée.
14. Les commandes enregistrées perdaient leur sélection, le reset réinitialisait leur temps, et undo pouvait rendre le compteur d’IDs différent entre original et replay. Le clip conserve désormais les cibles, le vrai document cible d’un reset et une horloge indépendante ; le compteur d’identité reste monotone. L’historique non rejouable arrête explicitement l’enregistrement en conservant le clip.
15. Le scénario demandé était remplacé par un étirement générique. Les sept scénarios possèdent maintenant leur déroulé et leurs préconditions ; le rapport contient le clip exact. La lumière animée fige la physique tandis que le temps de lecture avance.

## Frontières de travail pour Grok

Le détail des 18 lots, de leurs fichiers, états, API et critères est dans [grok/README.md](grok/README.md). Grok n’a pas été exécuté ou remplacé par un autre modèle dans cette session. L’interface livrée est une référence d’intégration réalisée avec Codex.

Peuvent être repris dès maintenant : composants G01/G02/G05, présentation du registre G03/G04/G06, galerie G09, responsive/accessibilité G10, édition G11/G12, bibliothèque G13/G14, parcours d’image G15, aide G17. G07/G08/G16 doivent conserver les limites et états d’erreur mesurés du moteur.

Restent côté Codex : performances du laboratoire ; calibration optique et anticrénelage de surface ; volumes et collisions extrêmes ; qualification des changements de moteur/perte GPU ; boucle préparée et seek/checkpoint inter-instance ; validation finale des budgets. Une UI ne doit jamais masquer ces limites avec un autre moteur ou des constantes modifiées.

## Vérification automatisée

`npm run check` via Portly `tmp_77d8e6ee` : les treize programmes de vérification, TypeScript et Vite passent, y compris le cycle de vie GPU avec les vrais gestionnaires Three r185 et un périphérique doublé. L’avertissement de taille du bundle Vite demeure : environ 1,11 Mo brut / 317 Ko gzip, notamment Three.js, shaders et services. Aucun seuil de performance n’est déduit du build.

La validation finale comprend 109 assertions de contrat, 26 assertions UI et 37 assertions de relecture, en plus des tests de physique, SDF, ressources et services. Les contrôles GPU de la version livrée sont conservés dans `artifacts/implementation-2026-09-08/gpu-delivery.json` : les 13 scènes de champ et les trois scénarios volumétriques sont verts.

Les tests d’intégration utilisent le vrai `HybridEngine`, `JellyWorld` et leurs cages, et vérifient snapshots, momentum, historique, IDs et restauration après échec. Les tests GPU ne sont pas simulés par ces tests CPU : leur rapport provient du navigateur.

## Recette navigateur

Chromium embarqué de Codex, WebGPU, viewport contrôlé à 1280×720, DPR 1. Les réglages exacts doivent accompagner chaque mesure ; cette machine n’est pas un banc matériel isolé. Les captures sont des images réelles du navigateur. L’audit initial reste dans `artifacts/audit-2026-09-08` ; les preuves de cette livraison dans `artifacts/implementation-2026-09-08`.

- Champ GPU : succès sur les 13 scènes, y compris É, Ç, cages, unions colorées, pont et limite de brique.
- Labo Léger, blob de 4 896 particules : Gelée 0,5 s et 1 s, Sirop 0,5 s, tous flags à zéro et ressources libérées. Les trois smokes restent verts après transfert par cellules actives puis passage Léger à 1/480 s. Ce changement de pas est explicite et modifie légèrement les trajectoires ; il n’est pas présenté comme bit-identique.
- Studio : `JELLY AAAA ÉTÉ` conserve douze glyphes ; sauvegarde locale « OO — recette été » puis rechargement après modification de texte.
- Manipulation : sélection conservée au relâchement ; aucune attache résiduelle (`data-grabbing=0`) ; backend `gpu` pendant les gestes. Les tests mécaniques complètent les observations d’interface pour undo/redo.
- Image : 1080×1080 et 2160×1215 décodés dans l’aperçu ; fond inclus, aucune commande dans l’image ; ratio corrigé après reproduction.
- Animation : enregistrement, lecture de 18,8 s, pause à 7,2 s et arrêt ramenant à la scène interactive. Après correction des commandes : clip de 17,3 s contenant `OO` → `GEL`, reset vers le document initial et Tout cadrer, relecture complète sans erreur et retour au document interactif. Export observé : 250 PNG pour 8 267 ms simulées, 1080×843, 30 images/s, archive de 86 854 297 octets (82,83 Mio), manifeste confirmé par le service. L’intervalle final peut être plus court pour conserver la durée exacte. Une annulation de capture rend les commandes à nouveau disponibles et restaure la scène.

### Résultats complémentaires observés

- Cycle de vie : cinq minutes au repos sans variation des compteurs suivis, zéro brique sale. Après correction complète, vingt resets réels : 4 attributs de stockage / 75 497 472 octets, 1 buffer indirect / 12 288 octets, 33 textures et 19 cibles constants ; uniforms 59→55 et programmes 28→26 après libération des caches initiaux. Ces compteurs décrivent les ressources suivies par Three, pas toute la mémoire du GPU.
- Dix lettres hybrides : 731 images simulées, médiane 16,7 ms, p95 49,2 ms, maximum 383 ms ; 216 briques, 28 884 sommets, aucun débordement, zéro brique sale au repos. CPU physique médian 0,4 ms ; maillage GPU médian 1,90 ms sur cinq échantillons matériels. Cette observation n’est pas le protocole normalisé de 30 s et ne valide pas le p95 cible de 20 ms.
- A/B GEL Standard, avant second transfert optimisé : premier passage hybride 30 008,2 ms, médiane 17,0 ms / p95 66,7 ms ; passage volumétrique arrêté pendant stabilisation après une image >500 ms. Rapport et capture hybride réels conservés ; deux passages reçus sur six, résultat explicitement incomplet. Aucun FPS simulé n’est substitué au passage manquant.
- Laboratoire avant optimisation du pas : Standard GEL, 27 223 particules, seulement 7 frames et 1,072 s simulée avant protection ; physique GPU médiane 241,14 ms sur deux échantillons. Léger GEL, 7 905 particules, 640 frames et 37,269 s simulées, médiane 66 ms / p95 116,7 ms, aucun flag d’instabilité avant pause sur une interruption >500 ms. Ces mesures identifient le coût physique sans valider 30 fps. Les rapports conservent grille, matières et pas exacts.
- Laboratoire Léger optimisé, GEL : 3 681 frames sur 81,283 s simulées, médiane 17,2 ms / p95 48 ms / maximum 98,2 ms ; physique GPU médiane 4,784 ms / p95 9,437 ms sur 81 requêtes. 7 905 particules, 64³, pas fixe 1/480, aucun flag. Grab réel ciblant un objet puis relâchement : état encore stable après 184,652 s simulées et aucune attache résiduelle. Ce relevé interactif ne remplace pas la comparaison normalisée et le p95 cible demeure non validé.
- Le candidat Standard Gelée à 1/480 a échoué au contact après 0,2875 s (déterminant 0,178383, seuil 0,18). Il a été retiré. Standard conserve 1/960, même si le CFL nominal semblait autoriser le pas supérieur. L’erreur est désormais affichée dans l’interface et exige une relance.
- 390×844 et 768×1024 : aucun débordement horizontal ; commandes principales ≥44 px. Le panneau inférieur est borné à 52 % de hauteur et son rectangle est réservé au canvas. À 390 px, 301 px de canvas restent disponibles au-dessus du panneau ; les réglages n’occultent plus la matière. Escape ferme et restitue le focus à Réglages.

Ces résultats ne valident pas encore les objectifs de performance de la roadmap. Le zoom navigateur 200 %, le tactile sur appareil réel et la perte matérielle du périphérique ne sont pas déclarés vérifiés.
