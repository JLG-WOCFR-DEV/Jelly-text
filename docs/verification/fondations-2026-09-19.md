# Premières améliorations — 19 septembre 2026

Travail local sur `573d358` avec les modifications préexistantes conservées. Aucun commit ni déploiement. Cette étape amorce R0/R1/R2 ; elle ne clôt pas la roadmap.

## Corrections livrées

- **Prise après rotation.** L’offset de l’ancre passe en coordonnées monde ; la demande de déformation revient en coordonnées locales avec yaw et squash. Le centre suit l’ancre de repos ; la cage reçoit le tirage résiduel, sans compter deux fois sa déformation.
- **Rattrapage hybride.** `stepInteractive` admet au plus 50 ms, soit 12 pas de 1/240 s. Physique, déplacement Explorer, temps de scène et enregistrement utilisent la durée admise. Les fractions de pas sont conservées ; le retard écarté ne devient pas une dette. `step` reste exact pour replay, capture et benchmarks. Le mode volumétrique garde sa politique existante.
- **Diagnostics.** Chaque frame interactive collectée conserve durée demandée, admise, écartée, nombre de pas et reliquat dans `frames[].simulation`. `frameMs` et Auto continuent à utiliser le vrai intervalle navigateur. Ce plafond ralentit ponctuellement le temps simulé : ce n’est pas un gain de fréquence d’affichage mesuré.
- **Bulles.** Sphère unité et rayon de repos déterministe de 0,35 à 0,9 mm. La matrice d’instance approxime localement la déformation du corps, y compris taille, squash, yaw, cage et absorption. Un seul mesh, mêmes comptes et limite de 64. L’optique des bulles reste à qualifier en gros plan.

## Preuves

Baseline `npm run check` verte : job Portly `tmp_5988a1d0`.

| Régression | Avant | Après |
| --- | --- | --- |
| Prise immobile, yaw 90° | Déplacement parasite de 1 mm au premier pas (`tmp_f9670125`) | 0 dans la tolérance 1e-9 ; quatre yaw, trois squash et tirage équivariant (`tmp_32b3bc03`) |
| Retard de 100 ms | 24 sous-pas (`tmp_4cc4062d`) | Au plus 12 pour 100/250/400 ms ; pas de dette à la frame suivante |
| Horloge exacte | Parcours préexistant | 400 ms = 96 pas ; 1 seconde conservée à 30/60/90/120/144 Hz |
| Rayon des bulles | 0,064 mm (`tmp_9f8a9c28`) | Dans la plage 0,35–0,9 mm au repos ; rayon doublé pour taille 2 |
| Enveloppe des bulles | Seuls les centres étaient testés | Tous les sommets restent intérieurs pour tailles .5/1/2, squash .55/1/1.4, yaw 90° et une cage cisaillée |

Validation finale : `npm run check`, job `tmp_a173b602`, **exit 0** : tests CPU, TypeScript, build Vite et assets distribués. Deux tentatives intermédiaires ont exposé des erreurs de typage dans les tests ajoutés ; corrigées avant cette validation. Avertissements déjà présents : taille du bundle Three et callback `reportOcclusion` absent dans un mock UI.

Navigateur local `http://127.0.0.1:5273/`, serveur Portly existant : scène rendue, ajout de mascotte, Malaxer → prise/relâchement → Annuler. L’historique propose ensuite « Rétablir : Malaxer la gelée ». Aucun warning/erreur console observé. Cette recette courte ne remplace pas les 50 gestes, la qualification tactile, le replay visuel ni un benchmark GPU avant/après.

## Suite

Le [relais UI Grok](../grok/relais-2026-09-19.md) a été lancé depuis l’interface native de Cursor : Grok 4.6, effort Medium, environnement This Mac et dossier local Jelly Text. L’agent a confirmé la lecture du brief et commencé G12 ; ce lot reste en cours. Le travail moteur ultérieur reste dans les plans 001–003 ; ne pas réécrire le solveur avant qualification des prototypes.
