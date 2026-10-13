# 002 — Rendre les volumes et les textures lisibles

> Mise à jour du brief personnage, 25 septembre : suivre en priorité [004 — Personnage Softie, IA / effort](/Volumes/Dev/Code/Jelly-text/plans/004-personnage-softie-ia-effort.md). Les bulles ont déjà été corrigées en échelle ; leur densité et leur optique sont à qualifier. Le bois est différé pour concentrer ce cycle sur le gel.

- Statut : PARTIEL — gel, bulles, peau lisse et contours de fusion livrés et recettés localement via le [plan 004](004-personnage-softie-ia-effort.md). Mobile et cas extrêmes restent à qualifier ; bois et microtextures restent différés. Les extraits ci-dessous décrivent la baseline du 19 septembre, pas les défauts actuels.
- Commit audité : `573d358` + modifications locales au 19 septembre 2026
- Importance : HIGH
- Catégories : qualité visuelle, performance, cohérence d’échelle
- Périmètre estimé : bulles, maillage, matériau, sol et fixtures ; 4–6 jours pour le premier jalon, hors développement d’un LOD général

## Problème et preuves

[bubbles.ts:45](/Volumes/Dev/Code/Jelly-text/src/graphics/bubbles.ts:45) crée une géométrie déjà exprimée en mètres :

```ts
private readonly geometry = new THREE.SphereGeometry(BLOB_RADIUS * 0.078, 8, 6);
```

Puis [bubbles.ts:85](/Volumes/Dev/Code/Jelly-text/src/graphics/bubbles.ts:85) utilise un autre rayon comme facteur d’échelle :

```ts
const radius = BLOB_RADIUS * (0.55 + squash * 0.16) * Math.max(0.45, body.scale);
this.scratch.scale.setScalar(radius);
```

Avec `BLOB_RADIUS=.034`, le diamètre au repos est ~0,128 mm. La position suit la taille de l’objet ; ce facteur d’échelle ne la suit pas.

La surface est reconstruite avec une cellule de 5,4 mm ([constants.ts:36](/Volumes/Dev/Code/Jelly-text/src/constants.ts:36)). Le profil High augmente les pixels et les caustiques, pas la géométrie. L’épaisseur optique a un plancher de 8 mm et un plafond de 60 mm ; le bois ne varie que dans la couleur, avec une rugosité constante de .78.

## Cible et conventions

Garder la goutte unique, le bleu Myrtille, le sol bois et la chaîne NodeMaterial existante. Utiliser les mètres monde pour l’échelle physique. Préserver la parité CPU/GPU, les ouvertures typographiques et le `InstancedMesh` unique de bulles.

Pour les bulles, choisir une convention non ambiguë : **sphère unité, échelle d’instance = rayon final en mètres**. Point de départ artistique à comparer, non mesure de réalisme : rayons déterministes de 0,35 à 0,9 mm pour la mascotte de taille 1. Appliquer `geometry.size` et la déformation appropriée ; garder d’abord les comptes actuels 3/6 et la limite globale 64.

Pour la surface, comparer **5,4 mm et 2,7 mm sur la mascotte seule**, à caméra et budget pixels identiques. Ce second niveau est un essai borné : ne pas l’activer globalement avant vérification des budgets et limites de briques.

## Étapes

1. Produire des captures de référence : mascotte seule, JELLY, O/B/8/S ; face, trois-quarts, profil ; lumière Studio bleu et scène neutre. Inclure un motif visible derrière le gel pour lire la réfraction.
2. Corriger la convention des bulles. Mesurer les rayons mondes et vérifier que toute leur enveloppe reste à l’intérieur sous taille/squash/cage, pas seulement leur centre. Tester leur visibilité et l’ordre de rendu à travers le corps ; ne pas assimiler le compte d’instances à une preuve visuelle.
3. Comparer les deux résolutions géométriques bornées. Séparer dans l’analyse les angles de silhouette et les discontinuités de normales. Conserver les garde-fous de capacité ; publier sommets, briques, buffers et durée GPU.
4. Calibrer ensemble absorption, épaisseur et lumière avec des formes minces/épaisses. Garder le plancher actuel tant qu’une alternative n’assure pas sa stabilité temporelle. Tester une estimation plus précise du trajet sur la scène bornée ; décider ensuite de son budget et de sa généralisation.
5. Ajouter au bois une normale et une rugosité corrélées au grain. Source possible : textures CC0 Poly Haven ou textures produites dans Material Maker. Partir de cartes 1K, comparer 2K seulement si un gain est visible. Préserver une couleur correctement déclarée et des cartes de données en espace linéaire ; activer mipmaps/filtrage adaptés.
6. Si le budget le permet, ajouter une microvariation très légère au gel. Définir d’abord des coordonnées de repos qui suivent la déformation et une règle de mélange lors des fusions. Aucun bruit dépendant du temps pour cacher les défauts.
7. Vérifier les caustiques pendant une translation lente ; si leur cadrage produit des variations, stabiliser ce cadrage avant d’introduire un historique temporel. L’accumulation n’est acceptée qu’avec contrôle du ghosting.

## Limites de périmètre

Pas de migration R3F/Drei, ni de path tracing dans la boucle interactive. Pas d’augmentation automatique des particules. Ne pas changer simultanément la physique et l’optique pendant les comparaisons. Un vrai LOD multirésolution et ses raccords demandent un lot supplémentaire si le prototype l’exige.

## Vérification

Exécuter `npm run check` dans un job Portly, comme imposé par `AGENTS.md`. Compléter les tests de bulles par les dimensions mondes, puis faire tourner le diagnostic GPU de surface existant.

Recette visuelle : déplacer très lentement l’objet sous la grille, tourner la caméra, étirer un S, compresser la goutte, comparer taille .5/1/2. Vérifier que les motifs restent attachés au matériau, que O/B/8 gardent leurs ouvertures et que les bulles restent lisibles sans ressembler à des paillettes.

Terminé lorsque la comparaison au même cadrage montre une silhouette plus régulière, une profondeur lisible et un bois plus crédible, avec chiffres de coût et aucune régression des scénarios. Le mobile reste non qualifié tant qu’un appareil réel n’a pas été mesuré.
