# Plans Jelly Text

**Plan d'exécution, 10 novembre 2026.** Le [plan 020](020-meilleur-jeu-opus-codex.md) ordonne la suite du 019 pour que le joueur sente la différence : caméra, île, poches, dialogue et outil en main d'abord, puis premier jour, maison et voisins. Il répartit les lots entre Opus et Codex, fixe leurs règles de travail et tient l'état des lots.

**Bonbon Crossing, 24 octobre 2026.** Le [plan 019](019-bonbon-crossing-architecture.md) fait le bilan du village face à Animal Crossing, propose l'architecture cible (jeu séparé de l'éditeur, simulation pure, contenu en données, île en tuiles, gelée à niveaux de détail) et un plan en huit phases. Décision : pas de passage à l'Unreal Engine, avec un critère de réexamen.

**Village bonbon, 23 octobre 2026.** Direction choisie par le propriétaire : **découverte, saisons et rituels quotidiens**. Le [plan 016 — Un petit Animal Crossing au pays du bonbon](016-village-bonbon-codex.md#état) consigne le village jouable et son dernier état. Le [plan 017 — Habiter le village bonbon](017-vivre-au-village-bonbon.md) propose la suite : une promenade qui change, quatre saisons de confiserie et des rendez-vous accueillants. Première tranche **livrée : l'herbier de praliné**, une piste de feuilles de biscuit menant à un goûter et à un cachet à exposer. [Tests, captures et mesures](../docs/verification/herbier-praline-2026-10-23/README.md). Les autres promenades saisonnières, les vingt idées, les histoires des six voisins et la maison restent dans la feuille de route.

Le [plan 018 — Les gestes et les rituels du village bonbon](018-gestes-et-rituels-bonbon.md) approfondit la signature de Jelly Text : mots offerts, concert de gouttes, courrier flottant, broches de rencontre, cachets de confiseur et souvenirs translucides. Il contient une scène à choix et les questions à résoudre par les futurs essais.

**Promenade du givre livrée le 24 octobre.** Reconnaître deux cristaux identiques sur des fenêtres, choisir cacao ou lanterne au salon et exposer une lanterne givrée. Le carnet permet la reprise et la promenade souvenir avec retour à la saison du village. [Parcours et preuves](../docs/verification/givre-2026-10-24/README.md).

**Priorité du 29 septembre 2026.** Le plan [005 — Fusion, promenade et sol](005-fusion-promenade-sol-grok.md) est exécuté : [recette du 28 septembre](../docs/verification/fusion-promenade-2026-09-28.md). Le gel du plan 004 est retenu : [recette](../docs/verification/gel-bulles-2026-09-29.md). Les paupières aussi : [recette](../docs/verification/paupieres-2026-09-29.md). La chaîne effort, décollage, impact et joie est visible : [recette](../docs/verification/reactions-2026-09-29.md). La recette longue du plan 001 est faite : [gestes](../docs/verification/gestes-2026-09-29.md). Le profil des cages aussi : [cages](../docs/verification/cages-2026-09-29.md). La baseline GPU de R0 est publiée : [r0](../docs/verification/r0-gpu-2026-09-29.md). Reste le mobile réel. Les lots UX U1–U9, G11–G18 et F0–Q1 sont des acquis à conserver.

**Priorité personnage, 25 septembre 2026 : [004 — Matière et animations inspirées de Softie, IA / effort](/Volumes/Dev/Code/Jelly-text/plans/004-personnage-softie-ia-effort.md).** Visage limité aux yeux, à la bouche et aux sourcils ; aucune joue ni accessoire. Ce plan précise et réordonne les travaux personnage de 002/003. Voir aussi le [bilan actualisé](/Volumes/Dev/Code/Jelly-text/plans/bilan-2026-09-25.md).

Audit et propositions du 19 septembre 2026, basés sur `573d358` et les modifications locales présentes. Le premier lot de corrections est maintenant livré localement : [preuves et relais Grok](../docs/verification/fondations-2026-09-19.md).

Lire d’abord le [bilan et la roadmap](/Volumes/Dev/Code/Jelly-text/plans/etat-art-roadmap-2026-09-19.md). Les documents historiques et la roadmap racine conservent leur rôle. G12 et G13 sont déjà recettés : [sélection](../docs/verification/g12-selection.md), [sauvegarde](../docs/verification/g13-save.md). La baseline du 29 septembre ne les réécrit pas.

| Ordre | Plan | Importance | État |
| --- | --- | --- | --- |
| 0 | R0 : baseline et statut réel, dans le bilan | Haute | PUBLIÉ — [baseline du 29 septembre](../docs/verification/r0-gpu-2026-09-29.md) ; critère desktop tenu sur cette machine |
| 1 | [001 — Régularité et gestes](/Volumes/Dev/Code/Jelly-text/plans/001-regularite-gestes.md) | Haute | FAIT pour le périmètre nommé — pas de gain d’affichage revendiqué |
| 2 | [002 — Matière et surface](/Volumes/Dev/Code/Jelly-text/plans/002-matiere-surface.md) | Haute | PARTIEL — échelle et déformation des bulles corrigées |
| 3 | [003 — Mascotte expressive](/Volumes/Dev/Code/Jelly-text/plans/003-mascotte-expressive.md) | Moyenne | TODO |

001 doit précéder la qualification finale de performance de 002 et 003. Les lots de contacts, de cage enrichie et de laboratoire sont spécifiés au niveau roadmap et demandent une décision fondée sur les prototypes avant migration.
