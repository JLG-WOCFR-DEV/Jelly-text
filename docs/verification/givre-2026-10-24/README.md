# La promenade du givre — 24 octobre 2026

Deuxième promenade du [plan 017](../../../plans/017-vivre-au-village-bonbon.md). Le parcours reprend les fenêtres des trois commerces existants, avec des cristaux de sucre fixes et une lumière de vitrine plus chaude. La rivière, ses passages et les collisions conservent leur comportement.

## Ce que l'on découvre

La boulangerie et le salon de thé portent la même étoile à six branches. La pâtisserie présente un cristal différent, à quatre branches et losange central. Observer une fenêtre garde son dessin et sa date dans le carnet ; rien n'est arraché à la façade ni ajouté aux poches. L'ordre est libre et la troisième fenêtre est facultative. Le joueur choisit les deux dessins qui correspondent. Une comparaison erronée explique la différence, sans effacer les observations ni consommer de ressource.

Le motif reconnu ouvre la pause du givre au salon : boire un cacao chaud ou allumer une petite lanterne. Le premier rituel est enregistré, puis une lanterne givrée est offerte une seule fois. Refaire les rituels reste possible sans crédit quotidien, pépites ou amitié supplémentaires. Les poches pleines envoient le cadeau au courrier ; un courrier saturé laisse le cadeau disponible au salon.

La lanterne s'installe, se tourne, se range et suit l'historique d'aménagement. Sa présence et son orientation sont partageables ; les observations, la comparaison, le rituel et le cadeau reçu restent privés.

## Calendrier et reprise

Le givre est à l'honneur de décembre à février, d'après le jour du village et sa bascule à 5 h. Une promenade observée reste disponible au changement de saison. Le carnet conserve séparément les fenêtres observées, la comparaison reconnue, le premier rituel et le souvenir reçu.

Hors hiver, **Carnet → Givre → Faire la promenade du givre** active la promenade souvenir dans la composition courante. **Revenir à la saison du village** retire ses motifs et rétablit la couleur habituelle des vitrines. Le document, sa caméra et l'horloge restent identiques ; la page et les cadeaux ne sont pas réinitialisés. En hiver, le bouton Carnet ouvre directement Givre. Les deux pages Praliné et Givre restent accessibles depuis la même navigation.

Caramel donne un indice facultatif, également lisible depuis le carnet. Sa présence et ses horaires ne conditionnent aucun passage. Si les deux promenades aboutissent au salon, un choix donne accès aux deux pauses. La pêche face à l'eau conserve son action.

## Intégration

- Sous-état privé `frost` versionné dans `jelly-village-v1`, migration additive depuis les sauvegardes existantes. Une version future du sous-état reste protégée d'un écrasement.
- Placement des trois points d'observation dans le Worker local existant, avec cache de corridors, regroupement des éditions et rejet des résultats obsolètes. Une façade reste fixe ; son point d'observation se déplace sur terre ferme si un meuble le recouvre. Aucun nouveau calcul de grille sur le fil de chargement.
- Dessins SVG et géométrie procédurale communs pour les deux motifs. La position des cristaux tient compte du vitrage bombé et des présentoirs déjà modélisés. Aucun nouveau fichier binaire, particule, collision, changement du niveau de l'eau ou lumière ponctuelle.
- Cristaux, repères au sol et lanterne restent visibles en Éco et en mouvement réduit. La lanterne du rituel utilise le point sec qualifié devant le salon.
- Navigation et dialogues natifs, descriptions textuelles des formes, focus retenu dans le carnet et restauré à sa fermeture, boutons de 44 px au minimum. Fermer reste visible quand le carnet défile.
- Le catalogue passe de 32 à 33 descriptions et de 17 à 18 meubles ; toutes les entrées précédentes sont conservées. `frostlantern` utilise la collision `post` existante. Le cœur physique, les moteurs et le SDF restent inchangés.

## Qualification

Les règles couvrent les six ordres des fenêtres et les deux rituels, la comparaison incorrecte, le troisième cristal facultatif, l'inventaire et le courrier pleins, les étapes de reprise, la bascule saisonnière à 5 h, la migration du praliné et la protection des versions futures. Le placement est testé avec les trois emplacements obstrués ; le rendu est vérifié sans lumière ajoutée et avec libération des matériaux et géométries. Le partage, l'installation et l'historique de la lanterne sont couverts.

La première recette Chrome complète a réussi sur le serveur de développement (Portly `tmp_1053fc77`, 88,2 s, aucune erreur JavaScript) : marche réelle au clavier, rechargement partiel et après le cacao, changement de jour, comparaison incorrecte puis correcte, cadeau unique, aménagement tourné et historique, partage privé, téléphone simulé 390/320 px en Éco et mouvement réduit, courrier récupéré après avoir libéré une poche, retour hors saison et coexistence avec le praliné après une pêche nocturne.

`npm run check` a réussi (Portly `tmp_2970074c`, 83 s). Après les deux dernières corrections visuelles — lanterne sur le point sec qualifié et fermeture du carnet maintenue à l'écran — `test:frost`, `test:herbarium`, le build avec contrôle TypeScript et la vérification des 48 fichiers distribués ont réussi (`tmp_7d3bea80`, 12 s). Les vérifications ciblées comptent **213 assertions givre, 31 de chargement et 117 praliné**. Build qualifié : `index-BoQF1Ji_.js`, Worker `herbarium-placement.worker-DaGtZn6M.js`.

Les recettes du build de production (`tmp_0a80e495`) passent sans erreur JavaScript : [givre](frost/review.json), [praliné](praline/review.json), [activités](activities/review.json) et les deux chargements différés ([givre](loading-frost/review.json), [praliné](loading-praline/review.json)). Le village et le carnet restent utilisables pendant le calcul : 52 images et 49 tours de minuterie pour le givre, 47 images et 51 tours pour le praliné. Le dépôt du message au Worker prend respectivement 0,4 et 0,1 ms ; son travail en arrière-plan prend 883 et 784 ms.

La première [mesure de fluidité](performance/review.json), 30 s par profil sur RAF natif avec cristaux et deux lanternes visibles, **ne valide pas le budget** de 20 ms au p95 ni le maintien de trois habitants en Auto. Les p95 jour/nuit sont 17,7/33,7 ms en Auto, 33,4/33,9 ms en Équilibré et 17,6/33,3 ms en Éco. Auto descend à deux habitants ; Équilibré en conserve trois, Éco deux. La charge système relevée est élevée (load average 1 min de 57,8 à 88,6) : cette mesure ne permet pas d'attribuer le dépassement à la promenade. Le seuil et l'assertion restent inchangés, le rapport d'échec est conservé. Les recettes fonctionnelles précédentes ont réussi ; la qualification de performance restait ouverte à la fin de cet essai.

La [requalification du build final avec les nouveaux shaders d'eau](../eau-2026-10-24/README.md), `index-CNaWYNwF.js`, clôt ce point avec le givre et les deux lanternes visibles : Auto 17,6/17,4 ms et Équilibré 17,7/18,7 ms au p95, trois habitants présents pendant chaque mesure ; Éco 17,5/17,5 ms avec deux habitants. Chaque mesure dure 30 s sur RAF natif. Le passage est complété par une reprise Éco après la fermeture du navigateur dans sa dernière scène ; les rapports conservent cette interruption. Aucun seuil n'a été relevé.

![Les motifs reconnus dans le carnet](frost/03-les-deux-etoiles-reconnues.jpg)
![Le carnet sur 320 px, fermeture visible après défilement](frost/06-carnet-givre-320.jpg)

Les vues téléphone sont des émulations Chrome sur Mac. Elles ne constituent pas une mesure sur téléphone physique. Le temps de calcul du placement dépend de la composition et de l'appareil ; les points attendent leur validation en arrière-plan avant d'apparaître.
