# F8 — Qualification et bilan final

La qualification finale rejoue `npm run check`, les neuf recettes du lanceur, puis les parcours clavier Décor, découverte de la nuit et trois tours de changement de décor. La première visite est remesurée sur le build de production servi par Portly au port 5285, par la même recette CDP que F4, avec ses budgets renforcés pour exclure les atlas de rivière et l’atlas nocturne de ville du chemin critique de jour. La prévisualisation est arrêtée ensuite ; le serveur de développement 5284 reste disponible.

Les résultats, mesures, commits et limites de chaque lot sont réunis dans le [bilan F0–F8](../finitions-bilan-2026-10-18/README.md). Les captures et journaux de cette dernière exécution sont dans ce dossier.

Livré : `npm run check` vert (`check.log`), **neuf recettes vertes sans reprise** (`recettes/results.json`), puis clavier (`clavier-valide/`), découverte de la nuit (`decouverte-nuit/`) et trois tours de décors (`places/`) verts. Chrome installé visible, WebGPU, sans erreur JavaScript dans ces parcours. La ville donne **p95 18,4 ms** à une et quatre mascottes, médiane 16,7 ms, trois fenêtres de 180 images après chauffe par effectif, sous le budget inchangé de 20 ms.

Première commande composée : `tmp_26863fb2`, 365 s. Le contrôle complet et les neuf parcours passent, puis la recette clavier contrôle trop tôt le focus après le choix du salon, désormais chargé à la demande. La tentative `clavier/` est conservée. La recette attend maintenant la fermeture effective du panneau avant **la même assertion de focus** ; aucun seuil ni contrôle n’est retiré. Ce changement de synchronisation est expliqué dans le commit.

Les compléments corrigés et la mesure de poids passent dans `tmp_b124500f`, **126 s**. La découverte affiche l’aide, l’indice, le toast et le compteur 1/4. Les douze transitions de décors conservent les six objets au sec et le mot lisible.

| Première visite de ville | Avant F4 | Final F8 | Baisse | p95 final |
| --- | ---: | ---: | ---: | ---: |
| Bureau 1280 × 860 | 4 876 044 octets | 3 034 663 octets | **37,76 %** | 18,2 ms |
| Téléphone simulé 390 × 844, DPR 2 | 4 875 887 octets | 3 034 506 octets | **37,77 %** | 18,2 ms |

Les deux vues baissent d’au moins 37,76 %. Entrée JavaScript finale **592 254 octets**, sous 1 Mo. Les temps d’attente du signal prêt sont 3,031 / 3,026 s, sans promesse de gain de vitesse. `poids/review.json` contient les octets de chaque réponse et les captures. Aucun atlas Candy, atlas nocturne de ville, texture de salon, modèle salon/rivière ni outil lourd dans les requêtes initiales ; aucun actif externe. Même protocole de cache froid et en-têtes inclus qu’en F4.

Le serveur 5285 est arrêté par un `trap` après chaque commande composée, succès ou échec. Le serveur de développement 5284 est conservé. Aucun appareil téléphonique physique n’est qualifié ici. Les huit personnages du banc F6 restent la limite de cadence signalée dans le bilan.

`scope.json` confirme la branche, l’absence de modification des chemins en lecture seule, les neuf codes 0, les liens locaux valides, le poids de l’entrée et l’état des serveurs. La réservation de la prévisualisation arrêtée est ensuite retirée de Portly pour libérer 5285.
