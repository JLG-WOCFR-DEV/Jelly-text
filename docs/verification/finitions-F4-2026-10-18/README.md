# F4 — Première visite allégée

Build de production servi par Portly sur **5285**. Chrome installé visible, contextes neufs, cache HTTP désactivé via CDP. Somme des `Network.loadingFinished.encodedDataLength` de toutes les réponses HTTP (en-têtes compris), après chargement complet et 4 s de stabilisation. Aucune requête externe.

| Vue | Avant | Après | Baisse | p95 avant → après |
| --- | ---: | ---: | ---: | ---: |
| Bureau 1280 × 860 | 4 876 044 octets | 3 033 518 octets | **37,79 %** | 18,6 → 18,3 ms |
| Téléphone simulé 390 × 844, DPR 2 | 4 875 887 octets | 3 033 361 octets | **37,79 %** | 18,5 → 18,3 ms |

Mesures et captures : `initial/`, `apres/` et `mesure-finale/`. Les temps de préparation de la première mesure sont 3,269 → 3,208 s au bureau et 3,143 → 3,107 s en vue téléphone ; ce faible écart n’est pas présenté comme un gain de vitesse. La répétition finale donne 3,373 / 3,335 s. Les octets restent identiques.

## Changements

- Les URL par défaut incorporées par `DRACOLoader` r185 émettaient ses décodeurs malgré `setDecoderPath`. Un transformateur Vite les réécrit vers les décodeurs locaux **avant** l’émission d’actifs. Aucun changement de `node_modules`. `dist/assets` ne contient plus de `draco_*` ; les trois fichiers de `dist/draco/` conservent leurs octets vérifiés.
- Les textures PBR se chargent par matériau au premier usage : parquet pour salon/bois/bassin, travertin pour son sol. La céramique reste procédurale. Le salon se charge à sa première visite ; la rivière et la ville conservent leur chargement à la demande. Les listes de requêtes prouvent leur absence du chemin critique de ville.
- Panneaux laboratoire, export image/vidéo/animation, bibliothèque et comparaison différés. Les services bibliothèque, PNG, comparaison et le cœur GPU volumétrique ont leurs chunks propres, sans requête à la première image. La façade du laboratoire garde le contrat du moteur hôte ; le cœur est inchangé octet pour octet hors en-tête (`scope.json`).
- Entrée JavaScript **587 200 octets**, sous le budget de 1 Mo, contre environ 1,56 Mo auparavant. Three.js est partagé dans son chunk (901 Ko). Les budgets d’entrée et de Draco sont désormais bloquants dans `verify-dist.mjs`.

## Vérification

```sh
node scripts/review-first-visit.mjs http://127.0.0.1:5285/ <sortie> <initial/review.json>
node scripts/review-deferred-tools.mjs http://127.0.0.1:5285/ <sortie>
node scripts/review-share.mjs http://127.0.0.1:5285/ <sortie>
node scripts/run-recettes.mjs http://127.0.0.1:5284/ --set tout --retry-failed --out <sortie>
npm run check
```

Commandes bornées via Portly. `npm run check` vert (`tmp_7f832de7`, 95 s), `check.log`. Treize nouvelles assertions sur l’import différé, l’état récent, la libération tardive et l’annulation avant allocation GPU. Les vingt cycles GPU avec périphérique doublé restent inchangés et verts. Le test de validation privée du laboratoire vise le cœur déplacé identique ; le test de lecture ouvre Studio avant d’inspecter le filtre désormais différé, avec toutes ses assertions conservées (39).

Chrome réel sur le build : copie enregistrée dans IndexedDB, bibliothèque, vrai laboratoire GPU GEL, panneau de comparaison (`outils-valides/`), WebM et PNG réellement produits et partagés/téléchargés (`partage/`). La première recette d’outils attendait à tort le filtre d’une bibliothèque vide ; le filtre apparaît après la première copie, comme avant. La première visite conserve aussi la sonde implicite de favicon (404, 157 octets) dans son total ; aucune ressource applicative n’échoue.

Les neuf parcours historiques et leurs tentatives sont conservés dans `recettes/`. La première promenade de ville s’est immobilisée à l’entrée du pont ouest ; la reprise autorisée, strictement inchangée, passe (p95 **18,5 ms**). Aucun parcours ni seuil n’a été assoupli. Le serveur de prévisualisation est arrêté après les recettes.

## Limites

Ce sont des cadences de Mac, pas de téléphone physique. Les contextes sont froids pour HTTP, sans prétendre purger les caches GPU du système. Le découpage de Three.js ne retire pas ses octets du téléchargement ; la baisse totale est mesurée indépendamment. Aucun fichier protégé modifié, aucune installation npm, aucun push ni publication.
