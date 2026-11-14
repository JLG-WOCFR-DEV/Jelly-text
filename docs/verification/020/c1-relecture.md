# C1 — images des objets et des créatures

Développement le 12 novembre, reprise et livraison le 14 novembre 2026. Codex, branche `codex/020-c1`, depuis **877c648** sur `claude/019-collecte`. **Non relu par Opus.** Aucun fichier de caméra, de physique, de sauvegarde ou de session du village n’est modifié.

## Ce qui est livré

Le catalogue actuel compte **36 objets**, et non plus 35 : la lanterne givrée s’y est ajoutée. Les **99 créatures** et les **21 plantes** du jardin ont aussi leur image. Un dernier portrait commun représente tous les fossiles non expertisés, sans révéler leur espèce : **157 PNG transparents de 128 × 128**, 910 774 octets au total, dans `src/assets/item-icons/`.

La scène dédiée reprend les seize meubles du GLB du jeu, les modèles de feuille et de lanterne et les trois formes de plantes de `VillageGarden`, avec les couleurs du contenu. Les autres objets et les créatures ont des modèles de portrait procéduraux : silhouettes par famille, couleurs de confiserie, reliefs pour les fossiles. Ce sont des portraits supplémentaires, pas une modification des ombres de poissons ni des insectes instanciés du monde.

La génération est reproductible depuis ce checkout et son serveur Portly :

```sh
node scripts/review-render-icons.mjs http://127.0.0.1:5274/ artifacts/020/c1/regeneration --write
```

À exécuter par `portly temp`, puis `portly wait`. Le serveur doit disposer des décodeurs Draco locaux préparés par `npm run build`. Sans `--write`, le script garde les images dans son dossier de rapport. Il vérifie chaque modèle visible, sa marge transparente, le nombre d’images et leur unicité. GPU et erreurs de rendu figurent dans le rapport ; le GPU occupé ne bloque pas cette recette fonctionnelle. Les images sont copiées dans les sources **après fermeture de la scène**, pour éviter un rechargement Vite en cours de rendu.

Poches, choix illustrés des commerces et Bonbonthèque emploient ces mêmes PNG. La lettre de remplacement est retirée. Les noms restent dans le texte ; les images adjacentes sont décoratives (`alt=""`). Le chargement est différé et les PNG restent des fichiers distincts dans le build, sans les incorporer au JavaScript. Les espèces non découvertes ne montrent ni nom ni image. Les plantes ont désormais leur propre salle, sans être comptées comme des dons au musée. La navigation des salles se replie à 320 px.

## Vérifications

- Génération finale : **157 images distinctes, non vides, sans bord coupé**, Portly `tmp_da2a055b`, 17 s avec le contrôle de types, GPU **96 %**. Plusieurs portraits et la planche complète ont été regardés.
- Types racine et packages, **110/110 entrées de `npm test`**, puis groupes floor (1), shapes (1) et basin (7) : **119/119**. Build et `verify-dist` verts, 198 fichiers d’assets. Passage après correction des fossiles : Portly `tmp_051669fa`, 98 s. Contrôle complet rejoué à la reprise du 14 novembre : **Portly `tmp_5e17276d`, 80 s, sortie 0**, avec journal intégral dans `artifacts/020/c1/cpu-resume.log` (l’ancienne copie `cpu-reviewed.log` ne gardait que la fin du build).
- Recette `review-village-icons` : **verte**, Portly `tmp_c9524e82`, 24 s, GPU **61 %**. Dix-sept entrées de poches couvrent objets, outils, créatures, plantes et fossile secret. Les six salles décodent les 156 images découvertes à leur taille native, avec leurs noms. Une seconde sauvegarde vérifie que les poissons inconnus restent masqués. Capture des plantes à **320 px**, sans débordement, et planche complète inspectées. Preuves : `artifacts/020/c1/targeted-reviewed/`.
- Suite village, avec la nouvelle recette enregistrée : **25/25 vertes au premier essai**, Portly `tmp_f31c4762`, `artifacts/020/c1/village-reviewed/results.json`. Passage terminé le 12 novembre, de 00:35 à 00:57 heure de Paris ; GPU du lanceur **81–100 %**, des recettes **58–100 %**. Aucune erreur JavaScript ou de rendu dans les rapports. Code servi figé et captures inspectées. À la reprise du 14 novembre, les 157 PNG ont été comparés aux empreintes de la génération finale : aucun écart.

La première génération a été interrompue par un rechargement Vite lors de l’écriture d’un PNG dans les sources ; le rapport rouge reste dans `generation/`. Une planche intermédiaire montrait quatre paires identiques : leurs modèles ont été distingués, et le générateur vérifie désormais l’unicité. Le premier passage CPU donnait 109/110, uniquement à cause de la liste fermée des modules d’interface du jeu ; le journal reste dans `cpu-initial.log`.

La relecture interne a relevé un P2 : certains fossiles portaient un relief générique qui ne représentait pas leur sujet. Leurs modèles ont été corrigés : trilobite segmenté, insecte dans l’ambre, fougère en folioles, poisson et autres pièces avec leurs formes propres. La planche et la salle ont été capturées à nouveau ; le verdict sur cette correction est **P2 résolu**, sans autre correction sur ce point. Cette relecture ne remplace pas celle d’Opus. L’ancien passage village a été arrêté volontairement après 17 recettes vertes (sortie 143), avant cette correction ; ses résultats partiels restent dans `artifacts/020/c1/village/`, séparés de la campagne finale complète.

Le détecteur visuel signale six avis sur des lignes CSS héritées, non modifiées par C1 ; aucun changement de système visuel n’est ajouté pour les faire disparaître. Journal : `artifacts/020/c1/design-detect.log`.

## Point de relecture et périmètre

**Un fichier hors zone déclaré : `scripts/verify-architecture.mjs`.** Il autorise précisément `item-icons.ts` dans le jeu et ajoute une interdiction explicite d’atteindre la scène de génération `item-icon-models.ts`. Le Studio reste exclu ; la nouvelle scène n’entre pas dans le build du jeu. La garde passe 250 assertions. Ce changement attend la relecture d’Opus avec le lot. La comparaison documentaire interne confirme que C1 conserve la palette, la typographie et les surfaces existantes, sans modification durable du système de design ; son rapport est conservé dans `artifacts/020/c1/design-documentation-review.md`.

C2 fera la grille de vingt cases ; C4 fera la bulle de dialogue. La règle d’équipement de C3 est maintenant livrée sur `opus/020-c3` ; la suite de Codex repartira de cette branche après les relectures B1/B2/C3. Aucune mesure de cadence n’est tirée de ces rendus ou recettes fonctionnelles. Aucun push, aucune fusion.
