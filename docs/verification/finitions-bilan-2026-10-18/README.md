# Bilan des finitions F0–F8

Exécution autonome dans `/Volumes/Dev/Code/Jelly-text-codex-016`, branche `codex/016-finitions`. Un commit par lot, sans push ni publication. F7 facultatif a également été réalisé.

## Lots et preuves

Les validations Chrome utilisent le navigateur installé, visible, et WebGPU. Chaque commit a un `npm run check` vert : suites CPU, TypeScript, build et budgets de distribution. Les captures et les tentatives précédentes restent dans les recettes liées.

| Lot | État et commit | Navigateur | CPU et mesures | Limites |
| --- | --- | --- | --- | --- |
| [F0](../finitions-F0-2026-10-18/README.md) — Recettes | Livré, `4c47c11` | 9/9 parcours | `check` vert ; sorties uniques, journal et résultat par tentative ; `docs/` propre avec la sortie par défaut | Chemin local de Playwright du poste de recette |
| [F1](../finitions-F1-2026-10-18/README.md) — Décor accessible | Livré, `d0f5986` | Radios au clavier, Rivière rose, 21 h, annonces et focus | 25 assertions à livraison, **31** après les ajouts tactiles F6 | Annonces contrôlées dans le DOM, sans écoute avec lecteur d’écran physique |
| [F2](../finitions-F2-2026-10-18/README.md) — Découverte | Livré, `28be16d` | Aide, indice réel à 40 s, action Nuit et toast | 55 assertions coach, 2 196 défis ; **14 défis**, dont 4 en ville ; nuit validée après 3 s | Direct, incarné, à terre sur la place ; aucun défi en relecture |
| [F3](../finitions-F3-2026-10-18/README.md) — Objets au sec | Livré, `416826d` | Trois tours, JELLY lisible et sec | **176 assertions**, spirale 2 cm, annulation et greffe | Une scène sans emplacement libre signale une erreur récupérable ; aucun changement du solveur |
| [F4](../finitions-F4-2026-10-18/README.md) — Première visite | Livré, `feda57a` | Production froide, outils différés, vrai laboratoire GPU, WebM et PNG | **−37,79 %** à livraison ; entrée 587 200 octets ; 13 assertions de cycle de vie différé | Caches système GPU non purgés ; la première ouverture d’un outil ou décor différé attend son chargement ; aucun gain de vitesse promis |
| [F5](../finitions-F5-2026-10-18/README.md) — Nuit de ville | Livré, `3181e2b` | Avant/après ensemble, place et rue | Atlas **662 490 octets** ; luminance proche/loin **×3,59** ; p95 **18,3/18,2 ms** à 1/4 mascottes, écart 0/−0,1 ms ; cuisson CPU 207 s | Metal a planté au code 139 ; cartes de nuit statiques, sondes de gelée de jour et bascule discrète |
| [F6](../finitions-F6-2026-10-18/README.md) — Téléphone et Éco | Livré, `408d2a3` | 320 × 640 et 390 × 844, vrai geste tactile CDP, neuf recettes | Cibles **44 px**, zéro débordement ; 12 séquences de **60 s** ; Éco **0 lumière/0 halo** | Téléphone simulé sur Mac ; **8 personnages restent lents**, même en Éco |
| [F7](../finitions-F7-2026-10-18/README.md) — Rivière rose | Livré, facultatif, `23f54db` | Jour/nuit, quatre globes, atlas réemployés, courant intact | GLB **395 284 octets** ; cartes **477 580 / 262 102 octets** ; luminance **×1,214** ; cuisson CPU 267 s ; p95 indicatif 18,1 ms sans personnage | Pas de sondes locales de réflexion pour les gelées de rivière ; bascule d’atlas discrète |
| [F8](../finitions-F8-2026-10-18/README.md) — Bilan | Livré, ce commit | 9/9 sans reprise, clavier, nuit et trois tours de décors verts | `check` vert ; première visite **−37,76 %** ; entrée **592 254 octets** ; p95 ville final **18,4 ms** à 1/4 mascottes | Téléphone physique et republication restent au propriétaire ; synchronisation de la recette clavier corrigée, assertion de focus conservée |

## Première visite

| Vue | Avant F4 | Final F8 | Baisse |
| --- | ---: | ---: | ---: |
| Bureau 1280 × 860 | 4 876 044 octets | **3 034 663 octets** | **37,76 %** |
| Téléphone simulé 390 × 844, DPR 2 | 4 875 887 octets | **3 034 506 octets** | **37,77 %** |

Les deux vues baissent d’au moins **37,76 %**. À livraison F4 : 3 033 518 / 3 033 361 octets, soit −37,79 %. Les finitions suivantes ajoutent au total seulement 1 145 octets au premier téléchargement. Le p95 relevé pendant cette première visite finale est **18,2 ms** dans les deux vues ; attente du signal prêt 3,031 / 3,026 s, sans promesse de gain de vitesse. L’entrée JavaScript finale pèse **592 254 octets**, sous le budget de 1 Mo.

Méthode inchangée : contextes Chrome neufs, cache HTTP désactivé, somme des `Network.loadingFinished.encodedDataLength` après réseau stabilisé et 4 s d’attente. Les en-têtes et la sonde implicite de favicon sont inclus. Les requêtes du salon, de la rivière, des outils lourds et de l’atlas nocturne sont exclues du chemin critique de ville de jour. Aucun actif externe.

Preuves finales dans [F8](../finitions-F8-2026-10-18/README.md). Le contrôle CPU et les neuf parcours passent dans la première commande composée. La recette clavier complémentaire attendait à tort le focus avant fermeture, pendant le premier chargement du salon ; sa tentative est conservée et sa synchronisation corrigée, avec la même assertion. Les trois compléments et les deux mesures de poids passent ensuite au code 0. La prévisualisation 5285 est arrêtée, le serveur de développement 5284 reste sain.

## Ville sur viewport téléphone simulé

Mac, 390 × 844, DPR 2 ; même scène préparée par effectif, 2 s de chauffe et 60 s par mesure. Les écarts lents sont conservés. Chaque export contient les intervalles et les transitions effectives d’Auto.

| Heure et profil | p95, 1 personnage | p95, 4 personnages | p95, 8 personnages |
| --- | ---: | ---: | ---: |
| 13 h, Auto | 18,3 ms | 18,3 ms | 67,4 ms |
| 13 h, Éco | 18,3 ms | 18,3 ms | 67,7 ms |
| 23 h, Auto | 18,3 ms | 18,3 ms | 67,4 ms |
| 23 h, Éco | 18,3 ms | 18,3 ms | 67,6 ms |

La médiane reste à 16,7 ms à une et quatre mascottes. Auto descend effectivement en Éco à huit, sans retrouver une cadence fluide. Ces mesures ne sont ni un résultat de téléphone physique ni un chronométrage GPU isolé des cinq effets retirés. Les exports et les restaurations de checkpoint sont dans [F6](../finitions-F6-2026-10-18/README.md).

## Périmètre et transmission

Les fichiers en lecture seule sont inchangés : `src/physics/world.ts`, `solids.ts`, `mascot-control.ts`, `src/sdf/*` et `src/engines/*`. **Aucun fichier hors périmètre n’a été nécessaire.** Le solveur des parties greffées sur les meubles n’a pas été modifié. `npm install` et `npm ci` n’ont pas été exécutés. La physique n’a pas été retouchée pour faire passer une recette : le point d’approche du pont ouest contourne son poteau, avec les mêmes traversées à sec et le même budget p95 de 20 ms.

Le README décrit le démarrage depuis le worktree, Décor au clavier et au doigt, l’heure sauvegardée, les quatorze défis, les cuissons conjointes et le lanceur de recettes. Les images et les journaux de qualification permettent de reprendre les limites restantes sans écraser les recettes historiques.
