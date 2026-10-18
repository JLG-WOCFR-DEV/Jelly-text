# F6 — Téléphone et qualité Éco

Le panneau Décor est une feuille fixée à 12 px du bas, avec zone sûre et hauteur bornée. Sur mobile, il sort de la barre floutée : `backdrop-filter` crée sinon un bloc contenant pour ses descendants fixes, et la feuille se retrouve hors écran en Auto. Le clic dans cette feuille reste un clic intérieur ; fermeture et focus suivent le contrat de F1. Un redimensionnement la replace dans la barre au bureau, et sa destruction la retire du DOM.

Éco masque réellement la lumière ponctuelle de la statue et les quatre disques des lampadaires. La statue et les globes conservent leur émissif ; la lumière cuite reste visible. Auto utilise le même retrait si son profil effectif descend en Éco. Les compteurs du canevas lisent la visibilité des objets Three.js.

Le banc Mesures prend désormais le décor ville et l’heure de la composition. Il construit réellement trois scènes de ville, avec 1, 4 puis 8 personnages au sec, sans machine à vagues. Le JSON identifie le décor et l’heure. Le protocole historique du bassin reste inchangé hors ville : 2 s de chauffe puis **60 s entières** par effectif, intervalles lents conservés, composition et checkpoint physique restaurés après annulation comme après succès.

## Recettes

Toutes les commandes ci-dessous passent par `portly temp`, puis `portly wait`, dans ce worktree, contre le serveur 5284.

```sh
node scripts/review-decor-mobile.mjs http://127.0.0.1:5284/ <sortie>
node scripts/run-recettes.mjs http://127.0.0.1:5284/ --set tout --out <sortie> --retry-failed
node scripts/review-mobile-measurements.mjs http://127.0.0.1:5284/ <sortie> --decor town --hour 13 --quality auto
node scripts/review-mobile-measurements.mjs http://127.0.0.1:5284/ <sortie> --decor town --hour 13 --quality eco
node scripts/review-mobile-measurements.mjs http://127.0.0.1:5284/ <sortie> --decor town --hour 23 --quality auto
node scripts/review-mobile-measurements.mjs http://127.0.0.1:5284/ <sortie> --decor town --hour 23 --quality eco
npm run check
```

Chrome installé visible, WebGPU. `tactile-livre/` conserve le jour, la nuit Auto, la nuit Éco, le panneau et le curseur aux deux tailles, sur le code final du lot ; `tactile-final/` conserve la première vérification complète. Le geste emploie de vrais événements tactiles CDP, atteint **21 h** depuis 23 h et une seule annulation restaure 23 h. Le focus revient à Plus. Éco soumet **0 lumière / 0 halo**, Auto retrouve **1 / 4**.

| Viewport CSS | Feuille (gauche, haut → droite, bas) | Plus petite cible | Débordement horizontal |
| --- | --- | --- | --- |
| 320 × 640 | 12, 74 → 308, 628 | 44 × 44 px | 0 px |
| 390 × 844 | 12, 278 → 378, 832 | 44 × 44 px | 0 px |

`review-ergonomie` conserve toutes ses largeurs antérieures et ajoute 320 × 640, avec contrôle de la feuille aux deux dimensions. Les premières tentatives `tactile/` et `tactile-valide/` restent conservées : défaut du bloc contenant, puis mesure prématurée pendant l’animation d’ouverture. La recette attend sa fin avant de comparer les cibles aux 44 px, sans réduire ce seuil.

## Mesures et limites

`npm run check` vert (`tmp_c8dbdc9f`, 47 s). Décor : **31 assertions** ; coût nocturne : **6** ; protocole et interface de mesures : **37**. Les nouvelles assertions couvrent aussi l’annulation tactile et la perte de focus pendant l’admission asynchrone d’un geste.

Les neuf recettes sont vertes dans `recettes-validees/`, sans reprise. P95 ville **18,3 ms** avec une et quatre mascottes. Les deux échecs initiaux de `recettes/ville/` visaient le poteau (.015, .264) à l’entrée ouest : le point d’approche passe de x=.015 à x=.043, entre le poteau et la maison voisine. Les deux ponts restent parcourus au clavier, à sec, dans la même promenade, avec les mêmes assertions et le même budget de 20 ms. Le message de commit explique ce changement de trajet de recette.

Qualification séquentielle `tmp_e987091d` : **1 087 s**, neuf recettes puis quatre bancs, aucun autre test CPU ou GPU de ce worktree pendant les bancs. Les douze séquences durent chacune au moins 60 000 ms. Chaque dossier `mobile-<heure>-<qualité>/` contient les captures, le JSON complet avec tous les intervalles et `review.json`. Annulation et fin restaurent exactement le nombre de corps, la pose, la pause et l’horloge physique. Aucun échec, aucune requête externe ni erreur JavaScript.

| Ville, 390 × 844 simulé | p95, 1 personnage | p95, 4 personnages | p95, 8 personnages |
| --- | ---: | ---: | ---: |
| 13 h, Auto | 18,3 ms | 18,3 ms | 67,4 ms |
| 13 h, Éco | 18,3 ms | 18,3 ms | 67,7 ms |
| 23 h, Auto | 18,3 ms | 18,3 ms | 67,4 ms |
| 23 h, Éco | 18,3 ms | 18,3 ms | 67,6 ms |

Auto descend effectivement d’Équilibré à Éco avec huit personnages ; les transitions figurent dans les exports. **Huit personnages restent lents dans les deux profils.** Aucune amélioration de cette limite n’est revendiquée, ni de gain de cadence dû au retrait des seuls effets de nuit. Avec un ou quatre personnages, la médiane reste à 16,7 ms.

Ces vues sont simulées sur le Mac, DPR 2, **pas sur un téléphone physique**. Le p95 mesure les intervalles de callbacks présentés, pas un chronométrage GPU isolé de chaque effet. Retirer les cinq effets ne garantit donc pas un gain visible sur un écran déjà limité à 60 Hz. Aucun fichier protégé n’est modifié.
