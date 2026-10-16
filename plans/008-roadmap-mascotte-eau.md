# 008 — Feuille de route : mascotte vivante et jeux d’eau

14 octobre 2026 · Suite du [plan 006](006-mascotte-niveau-apps.md) (fait : vie au repos, toucher, sons, humeur, mise en scène, « elle mange les mots ») et du [bassin d’eau](../docs/verification/basin-2026-10-14/README.md).

Chaque lot se termine par `npm run check` vert via Portly, une recette navigateur avec captures, une page dans `docs/verification/` et un commit. Une suite de tests verte ne suffit pas : le rendu en mouvement reste le critère principal.

## Ordre et responsables

| # | Lot | Qui | Dépend de | Charge |
| --- | --- | --- | --- | --- |
| R0 | Validation humaine des sons, de l’humeur et de l’avalement | Propriétaire | — | S (10 min) |
| R1 | **Machine à vagues** et vraie simulation de l’eau ([plan 007](007-bassin-machine-a-vagues.md)) | Codex · GPT-6 Astra (repli : GPT-6.1 Sol) | — | L |
| R2 | Recette et intégration de R1 | Claude | R1 | M |
| R3 | Jouer dans l’eau | Claude | R2 | M |
| R4 | Sons de l’eau et réglage des sons | Claude | R0, R2 | S |
| R5 | Humeur persistante et accueil · fait | Codex (reprise) | — | M |
| R6 | « Elle lit ce que tu écris » · fait | Codex (reprise) | — | M |
| R7 | Sa lumière au sol | Codex · Astra | — | S–M |
| R8 | Qualification sur mobile réel | Propriétaire + Claude | R1–R7 | M, avec appareil |

R1 tourne en parallèle de R5 et R6 : ils ne touchent pas les mêmes fichiers.

## R0 — Ce que seul le propriétaire peut juger

Écouter les sons (prise, relâchement, tassement, décollage, atterrissage, ronronnement, rire, déglutition), laisser la mascotte seule deux minutes, lui faire avaler une lettre. Noter « trop fort », « agaçant », « pas assez ». **Livrable** : une liste de retours, à appliquer en R4.

## R1 — Machine à vagues · fait (Codex), intégré le 15 octobre

Voir le [plan 007](007-bassin-machine-a-vagues.md), qui fait foi. En résumé : un champ de hauteur simulé remplace les sinus et les sillages décoratifs, ce qui corrige la réserve « sillage illisible » de la revue du bassin. La pale est visible, avec quatre modes (Arrêt, Douce, Houle, Tempête). Les gelées dérivent et surfent. Le tout est déterministe, annulable et relu à l’identique.

## R2 — Recette et intégration de R1 · fait ([recette](../docs/verification/integration-vagues-2026-10-15.md))

- Relire chaque commit de Codex, rejouer `scripts/review-waves.mjs` via Portly, mesurer et comparer aux seuils du plan 007.
- Corriger ou renvoyer à Codex ce qui ne passe pas, puis intégrer sur la branche principale de travail.

**Acceptation** : les critères du plan 007 sont vérifiés par Claude dans le navigateur, pas seulement déclarés.

## R3 — Jouer dans l’eau · fait ([recette](../docs/verification/jouer-eau-2026-10-15.md))

Ce qui rend le bassin unique, en réutilisant l’existant :
- **Plaisir.** Joie en surfant une crête, frayeur quand une vague la frappe, déjà amorcées par le lot 5 du plan 007. Ajouter « barboter » : posée dans l’eau sans vague, la mascotte fait de petites ondes en respirant.
- **Humeur.** Elle aime l’eau si l’eau est douce. Après une Tempête prolongée elle est fatiguée et s’affaisse ; elle se requinque au calme.
- **Bulles.** Ses bulles internes montent plus vite et une bulle s’échappe à la surface quand elle plonge.
- **Manger.** Les lettres qui flottent dérivent vers elle avec la houle ; elle les avale (mécanisme existant).
- **Explorer dans l’eau.** Marcher dans le bassin devient nager : la vitesse est plus lente, le saut devient une petite éclaboussure. Les touches ne changent pas.
- **Scène** « Bain de lettres » : bassin, Houle, une mascotte, le mot JELLY qui flotte.

**Acceptation** :
- trente secondes de Houle avec une mascotte et cinq lettres : elle en avale au moins une sans intervention ;
- aucune lettre ne sort du bassin ;
- les réactions se lisent sur les captures.

## R4 — Sons : retours et sons d’eau

- Appliquer les retours de R0 : volumes, sons à couper, cadence.
- Ajouter un réglage de volume (léger, normal) en plus de l’interrupteur.
- Sons d’eau : clapotis de crête, éclaboussure d’entrée, bulle qui éclate à la surface. Tous synthétisés, soumis à l’interrupteur et silencieux pendant la relecture et l’export.

**Acceptation** : validation humaine, et aucun son en arrière-plan, en relecture ou à l’export (test d’instrumentation de l’AudioContext).

## R5 — Humeur persistante et accueil · fait ([recette](../docs/verification/companion-2026-10-15/README.md))

C’est ce qui crée l’attachement dans Finch ou Tamagotchi.

- **Mémoire.** L’humeur et la dernière visite sont mémorisées par mascotte, dans le stockage local du navigateur. Si le stockage est bloqué, l’app démarre neutre.
- **Accueil** :
  - après une courte absence, petit bonjour (regard et sourire) ;
  - après une longue absence, elle se réveille en baillant (paupières, puis joie) ;
  - le soir, selon l’heure locale, elle somnole plus vite.
- **Lettres avalées.** Elles sont déjà sauvegardées dans la composition ; on peut les faire « digérer » lentement, une par jour.
- **Respect.** Rien n’est envoyé hors du navigateur, et l’accueil est désactivable.

**Acceptation (tests)** :
- fermeture puis réouverture simulées : accueil adapté à l’absence ;
- stockage bloqué : aucune erreur ;
- relecture et export n’utilisent jamais l’heure murale.

## R6 — « Elle lit ce que tu écris » · fait ([recette](../docs/verification/lecture-2026-10-15/README.md))

Un éditeur de texte habité :
- pendant la saisie, la mascotte regarde la lettre en cours ; à la validation, elle se penche vers le mot ajouté ;
- quelques mots déclenchent une réaction : « bonjour » (salut), « dodo » (somnole), « miam » (bouche ouverte), son nom de forme, comme « lapin » (joie) ;
- la liste est courte, en français, sans fautes, et le comportement est désactivable.

**Acceptation** :
- les tests de saisie et de réaction passent ;
- aucune réaction pendant l’édition d’un champ du panneau qui n’est pas du texte de scène.

## R7 — Sa lumière au sol · fait ([recette](../docs/verification/lumiere-sol-2026-10-16/README.md))

- **Respiration.** La caustique et l’ombre de contact sous la mascotte pulsent doucement avec sa respiration.
- **Humeur.** Elles se teintent selon son humeur : plus chaude quand elle est joyeuse, plus pâle quand elle est fatiguée.
- **Dans l’eau.** Sa caustique se mêle à celles de l’eau.

**Acceptation** :
- captures à 0 s, 1,7 s et 3,4 s : pulsation visible mais discrète ;
- mouvement réduit : lumière fixe ;
- coût négligeable, sans passe supplémentaire.

## R8 — Qualification sur mobile réel

Le [banc et le mode d’emploi HTTPS](../docs/verification/mobile-banc-2026-10-16.md) sont préparés par le lot 4 du plan 009. La qualification ci-dessous reste ouverte jusqu’aux mesures du propriétaire sur un téléphone identifié.

- Un téléphone avec WebGPU identifié : 1, 4 et 8 personnages, bassin en Houle, toucher (boop, caresse, chatouille), sons, mouvement réduit, chauffe sur 10 minutes, reprise d’onglet.
- Ajuster la qualité Éco si la cadence n’atteint pas 30 images/s.

**Acceptation** : mesures relevées sur l’appareil. La simulation DPR 2 ne suffit pas.

## Hors périmètre de cette feuille de route

Accessoires (exclus par le brief personnage), comptes et données distantes, MP4, multijoueur.
