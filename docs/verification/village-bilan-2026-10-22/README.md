# Bilan V0–V9 — Village bonbon

Travail limité au worktree `/Volumes/Dev/Code/Jelly-text-codex-017`, branche `codex/017-village`. Dix lots dans l'ordre, un commit par lot. Aucun push ni publication. `node_modules` n'a pas été installé ou modifié. Les commandes bornées, Blender et les navigateurs passent par Portly, serveur réutilisé **http://127.0.0.1:5286/**.

## Livraison et preuves

| Lot | Commit | État final | Chrome réel, capture | CPU |
| --- | --- | --- | --- | --- |
| V0 | 5a77274 | Fondations et sauvegarde livrées | [Heure et jour](../village-V0-2026-10-22/chrome-final/03-nouveau-jour.jpg) | 19 assertions, horloge et migration |
| V1 | 65986f0 | Ramassage livré ; portraits des ressources incomplets | [Cinq prises continues, V8](../village-V8-2026-10-22/clavier/01-cinq-trouvailles-au-clavier.jpg) | 28 assertions après V8 |
| V2 | 0a9ab92 | Bloqué : performance et transitions par les portes | [Promenade native](../village-V2-2026-10-22/horloge-native/10h-18.jpg) | 3120 assertions en V2, 3125 au bilan ; 1488 d'horaires |
| V3 | 099b3d0 | Dialogue, demande et courrier livrés ; approche physique de la boîte à qualifier | [Récompense de Réglisse](../village-V3-2026-10-22/recette/03-recompense.jpg) | 26 assertions |
| V4 | fbafd2d | Vente, boutique et solde livrés | [Banc après rechargement](../village-V4-2026-10-22/valide/03-banc-apres-rechargement.jpg) | 14 assertions, sept jours |
| V5 | b082c18 | Seize meubles, atelier, pose, historique et partage livrés | [Banc devant la fontaine, campagne finale](village/village-furnishing/attempt-1/03-banc-pose.jpg) | 10 fabrication/historique, 503 placement |
| V6 | 3b978f4 | Activités livrées ; boules persistantes depuis V8 | [Luciole attrapée](../village-V6-2026-10-22/valide/04-luciole-attrapee.jpg) | 165 assertions |
| V7 | d8dc313 | Événements visibles ; budget de fête bloqué | [Fête](../village-V7-2026-10-22/chrome/02-fete-des-lucioles.jpg) | 1214 assertions, année simulée |
| V8 | f511379 | Téléphone et clavier verts ; performance bloquée | [Aménager à 320 px](../village-V8-2026-10-22/telephone3/village-amenager-320.jpg) | Contrôle complet vert |
| V9 | ce commit | Documentation et film livrés ; bloqué : trois recettes de performance | [Vidéo prête](final-demo/03-video-prete.jpg) | Contrôle final vert |

Les README de [V0](../village-V0-2026-10-22/README.md), [V1](../village-V1-2026-10-22/README.md), [V2](../village-V2-2026-10-22/README.md), [V3](../village-V3-2026-10-22/README.md), [V4](../village-V4-2026-10-22/README.md), [V5](../village-V5-2026-10-22/README.md), [V6](../village-V6-2026-10-22/README.md), [V7](../village-V7-2026-10-22/README.md) et [V8](../village-V8-2026-10-22/README.md) conservent les étapes, tentatives, blocages et journaux. Les limites anciennes résolues ensuite sont signalées dans ce tableau.

## Mesures et poids

Les premières mesures V8 ci-dessous remplacent seulement Date. `performance.now`, les temporisateurs et `requestAnimationFrame` restent natifs ; les anciennes captures fondées sur `page.clock` ne qualifient pas le budget.

| Situation, 1280 × 860 | Habitants dehors | Médiane | p95 | Charge cinq minutes |
| --- | --- | --- | --- | --- |
| Équilibrée, jour, 30 s | 3 tout le long | 16,7 ms | **31,8 ms** | 3,01 |
| Équilibrée, nuit de fête, 30 s | 3 tout le long | 16,7 ms | **33,3 ms** | 3,15 |
| Auto, jour, 30 s | 3 puis 2 | 16,7 ms | 18,6 ms, non qualifiant à 3 | 3,78 |
| Auto, nuit de fête, 30 s | 3 puis 2 | 16,7 ms | 18,7 ms, non qualifiant à 3 | 3,65 |
| Éco, jour/nuit, 30 s chacun | 2 | 16,7 ms | 18,6 / 18,7 ms | 3,57 / 3,46 |

Dernière campagne `tout`, [rapport de la matrice](tout/village-performance/attempt-1/review.json), 30 s par scénario, horloges natives :

| Qualité et moment | Population min–max | Médiane | p95 | Charge cinq minutes |
| --- | --- | --- | --- | --- |
| Auto, jour | 2–3 | 16,7 ms | 18,5 ms, non qualifiant à 3 | 2,70 |
| Auto, nuit de fête | 3–3 | 16,7 ms | **32,6 ms** | 2,79 |
| Équilibrée, jour | 3–3 | 16,7 ms | **18,7 ms** | 2,56 |
| Équilibrée, nuit de fête | 3–3 | 16,7 ms | **33,3 ms** | 2,50 |
| Éco, jour | 2–2 | 16,7 ms | 18,6 ms | 2,45 |
| Éco, nuit | 2–2 | 16,7 ms | 18,6 ms | 2,41 |

Le jour à trois a passé cette dernière fenêtre, alors qu'une fenêtre précédente atteignait 31,8 ms. Le budget n'est donc pas qualifié de façon stable ; la nuit dépasse encore nettement 20 ms. La recette finale de fête seule atteint **31,4 ms**. Les échecs portent sur ces valeurs réelles, jamais sur une horloge d'animation simulée.

Rapports : [trois habitants](../village-V8-2026-10-22/trois-habitants/review.json), [Auto et Éco](../village-V8-2026-10-22/performance-preparee/review.json). Budget de **20 ms non atteint** ; les assertions restent strictes. Les fenêtres courtes de deux secondes des autres recettes ne sont pas une preuve à trois. Les charges supérieures à 8 des anciens essais sont consignées dans leurs README et rapports.

Simulation réelle CPU de 60 s : joueur et trois habitants, aucun habitant dans l'eau, aucun replacement, tous parcourent plus de 5 cm (1,884 m, 3,021 m, 1,170 m dans la fixture). Le correctif 015029b reste inchangé.

Nouveaux actifs applicatifs : **701287 octets**, soit GLB Draco **149696** et seize PNG **551591**. Source éditable Blender : **181408 octets**. Total **882695 octets**. Aucun fichier audio. Les neuf autres lots ajoutent **0 octet d'actif applicatif binaire**. Modèles et portraits rendus sur **CPU** ; [script source](../../../scripts/build-village-items.py), [journal Blender](../village-V5-2026-10-22/blender.log). Les captures et films de vérification sont des preuves distinctes de ce poids applicatif.

## Vidéo

[Visite WebM](final-demo/visite-village.webm), **3187057 octets**, obtenue par Export → Vidéo → Télécharger. Trois habitants présents, **dérive horizontale mesurée nulle** pendant le film ; déplacements du joueur et saut réels. Bandeau et trouvailles masqués, actions désactivées, heure de composition **13 h** respectée alors que l'heure réelle simulée est 10 h. [Rapport](final-demo/review.json). Lecture effective vérifiée dans Chrome : **1280 × 772**, temps de lecture supérieur à 0,1 seconde. Le premier essai supposait une heure de document différente ; la fixture définit maintenant explicitement 13 h, l'assertion n'est pas relâchée.

## Campagnes finales

**Ensemble village terminé en 864 s : 8 recettes vertes, 4 rouges.** [Rapport intégral](village/results.json), [journal](village.log). Trois échecs portent sur les critères de performance (habitants, fête, matrice Auto/Équilibrée/Éco). Le quatrième était la fixture V0 : sa [reprise corrigée est verte](v0-corrigee/review.json), sans changement de l’attendu. Tous les parcours fonctionnels sont donc verts après cette reprise.

**Ensemble tout terminé en 1193 s : 18 recettes vertes sur 21.** [Rapport intégral](tout/results.json), [journal](tout.log). Les neuf recettes historiques sont vertes. Les trois rouges sont exclusivement `village-residents`, `village-events` et `village-performance`, sur le maintien de trois habitants ou le p95 de 20 ms. Le volet Village compte neuf recettes vertes et trois qualifications rouges sur douze ; les parcours des qualifications ont aussi leurs captures.

Contrôle CPU complet vert avant les campagnes : [journal](check-avant-recettes.log). Après la campagne, le pilote efface désormais l’ancienne commande de marche d’un habitant saisi ou greffé, tout en conservant celle du joueur incarné. Cinq assertions de transfert de contrôle complètent les 60 secondes de vraie physique, sans changer un fichier protégé. Les annonces et noms accessibles évitent aussi les accords de genre incorrects. **Contrôle final vert** : [npm run check](check-final.log), après les campagnes. Les quatre reprises Chrome ciblées sont vertes, sans erreur JavaScript : [ramassage](final-items/review.json), [activités](final-activities/review.json), [banc, saut et partage](final-furnishing/review.json), [vidéo décodée](final-demo/review.json). Aucun résultat rouge n’est présenté comme vert.

La recette V0 conserve l'attendu de **123 pépites après rechargement**. Sa fixture les prépare désormais avant le démarrage de l'application, puis effectue un second vrai rechargement : écrire directement dans localStorage sous un propriétaire actif était écrasé par sa sauvegarde normale à `pagehide`. Les assertions d'heure et de jour sont conservées. La recette V5 rapproche aussi la pose du banc de la fontaine et ajoute une assertion de position explicite, sans changer les assertions d’historique et de partage. V4 vérifie en complément une vente et un achat réellement obtenus par l'interface, puis leur rechargement.

## Limites et relais

Le budget avec trois habitants, les sorties et retours animés par les portes, les portraits des ressources et l'approche physique de la boîte restent ouverts. Les dialogues utilisent trente variantes par personnalité ; les cadeaux d’amitié utilisent une recette commune et une photo stylisée générique. Le concours de pêche est une invitation sans classement. L'étal est visuel. Les objets volontairement jetés restent dans la session. La plume apparaît un jour sur trois ; une demande peut nécessiter des trouvailles conservées d’une visite précédente. Les tests téléphone sont des émulations Chrome, sans téléphone réel.

À demander à Claude pour de nouvelles interactions : **assise animée sur un banc**, **porter un objet**, **poussée intentionnelle entre habitants**, **collision creuse d'une arche** et **pont installable au-dessus de l'eau**. Le saut et l'atterrissage sur le banc utilisent déjà les collisions existantes.

**Fichiers hors périmètre modifiés : aucun.** Le diff contre 8e60389 reste vide pour `src/physics/world.ts`, `solids.ts`, `solid-contact.ts`, `mascot-control.ts`, `src/sdf/*` et `src/engines/*`. Une nouvelle assise, un portage ou des collisions creuses demanderaient de définir un travail séparé dans ces composants avec Claude. Le budget restant appelle un profilage du moteur et des contacts avant de décider quel fichier protégé changer ; aucune nécessité précise n'est inventée à partir du seul p95.
