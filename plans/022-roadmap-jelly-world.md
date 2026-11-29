# 022 — Feuille de route de Jelly World : de la bêta 0.1 à la version 1.0

28 novembre 2026. Ce document consolide et améliore la suite du jeu à partir de l’état réel du dépôt et des plans [017](017-vivre-au-village-bonbon.md), [018](018-gestes-et-rituels-bonbon.md), [019](019-bonbon-crossing-architecture.md), [020](020-meilleur-jeu-opus-codex.md) et [021](021-beta-publiable.md).

Le **plan 019** reste la référence d’architecture logicielle. Le **plan 020** garde le journal détaillé des lots A–C et des vagues 1–4. Ce **plan 022** réordonne la suite par **versions jouables** centrées sur ce que vit le joueur, réintègre la signature gelée/typographique qui distingue Jelly World d’un clone, et corrige les goulets techniques apparus pendant l’exécution du plan 020.

---

## 1. Où en est le jeu aujourd’hui (28 novembre 2026)

### Ce qui est solide et jouable sur `beta/0.1` (`b8a25a3`)

- **Identité et entrées** : **Jelly World** s’ouvre à `/`, le **Studio Jelly Text** reste à `/apps/studio/` (redirection des anciens liens `/#scene=…` et de `/apps/game/`).
- **Socle technique (vague 1)** : séparation jeu/Studio (`src/ui/game-chrome.ts`, 39 nœuds DOM, `verify-architecture`), simulation à pas fixe découplée du rendu (`interactive-clock.ts`), sauvegarde modulaire IndexedDB (`packages/save`) avec import/export, protection multi-onglets et versions futures, récupération WebGPU après délai de 30 s (`c340c19`).
- **Regard et monde (vagues 2–3)** : caméra plongeante 45° avec démasquage de la ligne de visée (B1), courbure du monde (B2), sol d’île peint par saison, rivage animé et six chemins (B3), ombres de contact et raccord ville–île (B4), ciel et météo par heure et saison sur toute l’île (B5).
- **Mains et interface (vagues 2–3)** : 157 icônes rendues (C1), poches en grille 20 cases (C2), outil tenu en main, gestes et roue d’outils (C3), bulles de dialogue ancrées avec texte qui s’écrit (C4), dix voix babillées synthétisées (C5), cartes de prise « nouveau ! » (C6), Sucrophone centralisant carte, Bonbonthèque, carnet, courrier, recettes et réglages (C7).
- **Contenu et premier jour** : 99 créatures en données (34 poissons, 35 insectes, 22 fossiles, 8 coquillages), habitats, jardin et croisement de fleurs, usure des outils, deux promenades saisonnières (Herbier de praliné et Givre), arrivée personnalisée **D1** (nom d’île en lettres de gelée) et premier jour guidé **D2** jusqu’au don à Pistache.
- **Mesures locales sur `beta/0.1`** : 128/128 tests CPU, 203 assets vérifiés, cadence **18,2 à 18,4 ms au p95** sur `/` (Mac M4, Équilibrée, GPU libre, y compris trajet bourg–île sous la pluie avec courbure), **10/10** démarrages à froid et **10/10** à deux onglets sur Chrome HTTPS.

### Travaux livrés mais non fusionnés, et blocage courant

| Branche | SHA | Contenu | État réel |
| --- | --- | --- | --- |
| `beta/0.1` | `b8a25a3` | Candidat bêta (vagues 1–3 + WebGPU + D1 + D2) | **Ne pas publier tel quel** : perd un objet posé puis reposé après rechargement |
| `opus/021-recettes-build` | `ede37cb` | 5 recettes compatibles build HTTPS + `village-performance` sur `/` | Vertes en dev et sur build HTTPS ; **non relue, non fusionnée** |
| `opus/021-objets-poses` | `58c4712` | Correction collision `drop-N` + recette `review-village-put-down` | 128/128 tests, verte 2/2 ; **non relue, non fusionnée**. Reste ouvert : un objet laissé au sol (`loosePickups`) disparaît au rechargement ou au changement de jour |
| `opus/020-d3` | `c9e759d` | Règle pure des Gommettes (`packages/sim/stickers.ts`, 609 jours simulés) | 129/129 tests ; **écran et branchement à faire**, équilibre à régler, **non relue** |
| `codex/020-d5` | `fe74df7` | Note de l’île confiée à Calisson | Livrée sur `claude/019-collecte` ; **non relue, non fusionnée** |
| `codex/020-f1` | `cb6b04d` | 800 répliques (80 par habitant, par caractère/heure/saison/météo/amitié) | Livrée sur `claude/019-collecte` ; **non relue, non fusionnée** |
| `opus/020-b45-suites` | `f4f2211` | Reprise des réserves Astra B4/B5 (intégrée dans `beta/0.1`) | Contre-relecture Astra encore ouverte |

**Non encore validé avec des humains** : test des 10 minutes avec 3 nouveaux joueurs, écoute et réglage des 10 voix C5, lecteur d’écran réel, manette physique, iPhone/mobile réel, déploiement sur l’hébergement public cible.

---

## 2. Six améliorations par rapport à l’ancienne roadmap

L’exécution des plans 019–021 a révélé ce qui freine le jeu et l’équipe. Cette feuille de route corrige six points précis :

1. **Combler le « creux du Jour 2 » avant de construire les intérieurs.**
   Le Jour 1 est guidé, mais le lendemain le joueur n’a encore ni écran de Gommettes, ni adresse à lui, ni sons d’action, ni déblocages, ni les 800 répliques pourtant déjà écrites. La bêta 0.2 concentre tout ce qui rend le retour au Jour 2 immédiatement gratifiant.
2. **Avancer les sons du monde (H2) dès la bêta 0.2.**
   Dans le plan 020, H2 attendait la vague 5, après la maison. Or les sons de pas (herbe, sable, bois), d’eau, d’outils et le jingle de prise transforment chaque minute de jeu dès le premier jour, pour un coût technique faible.
3. **Donner « Mon adresse dehors » (N06) avant les intérieurs complets (E1–E4).**
   Entrer dans une maison demande un gestionnaire de scènes d’intérieur propre (E1). Sans l’attendre, offrir au joueur sa façade, sa couleur de toit, sa boîte aux lettres et sa plaque en lettres de gelée crée l’attachement dès la bêta 0.2.
4. **Réintégrer la signature Jelly Text (plan 018) et les 4 saisons (plan 017) dans le cœur de la route.**
   Le plan 020 s’était concentré sur les fondations « Animal Crossing ». Trois signatures propres à Jelly World reviennent au programme avant la 1.0 : les **mots en gelée offerts et enseignes** (G01), le **petit concert de gouttes / sonnette** (G02), le **cachet du confiseur** (G05), plus les saisons **Fraise** et **Citron** pour boucler l’année avec Praliné et Givre.
5. **Traiter l’économie et le catalogue comme un vrai système, pas comme des constantes.**
   A4 a mesuré environ **3 000 pépites par jour** pour un joueur assidu, et D3 s’annonce trop généreux. Avant de fixer les prix des agrandissements, ponts et rampes, on pose un tableau d’équilibre (revenus × puits de dépenses) et on étoffe le catalogue (de ~36 à **80+ meubles et variantes** + commande des objets déjà possédés).
6. **Supprimer deux goulets d’organisation : la dérive des branches et `village-session.ts`.**
   Cinq branches non fusionnées sur deux bases différentes (`claude/019-collecte` et `beta/0.1`) créent des conflits et des bugs qui passent entre les mailles. On passe à **une seule branche d’intégration**, une **CI sans GPU** sur chaque branche, et le découpage progressif de `src/runtime/village-session.ts` par domaine pour que plusieurs agents travaillent en parallèle sans file d’attente.

---

## 3. Les cinq jalons vers la 1.0

```
  [Jalon 0]                [Jalon 1]                [Jalon 2]                [Jalon 3]                [Jalon 4]
  Bêta 0.1                 Bêta 0.2                 Bêta 0.3                 0.9 (RC)                 1.0 & Suite
  « Le Premier Jour »      « Revenir demain »       « Chez soi & Musée »     « Une île vivante »      « Partager & Emporter »
  ───────────────────  ──▶ ───────────────────  ──▶ ───────────────────  ──▶ ───────────────────  ──▶ ───────────────────
  • Fix objets posés       • F1 (800 répliques)     • E1 Lieux/portes        • F2–F5 Voisins vivants  • Cartes postales
  • Fusions & CI           • D5 Note de l’île       • E2–E3 Maison           • G01/G02/G05 Signature    visitables (N20)
  • Qualification HTTPS    • D3 Écran Gommettes     • E4 Salles musée        • Saisons Fraise/Citron  • Mobile WebGPU réel
  • Essais humains (3)     • H2 Sons du monde       • E5 Maisons voisins     • G1–G4 Façonner l’île   • PWA & Manette réelle
  • Écoute voix C5         • D4 Déblocages          • H1 Musique horaire     • Fête préparée (N16)    • Visites synchrones
  • Déploiement public     • Mon adresse + Photo    • 80+ objets/variantes   • Année complète 100 %   • Passerelle Studio
```

### Jalon 0 — Bêta 0.1 publiable (« Le Premier Jour ») · priorité bloquante

Objectif : ouvrir une **bêta web publique, gratuite et solo** fiable sur Chrome et Edge desktop (WebGPU), avec zéro perte de données et une vraie reprise.

| Lot | Travail | Pilote | Critère de sortie |
| --- | --- | --- | --- |
| **0.1 · Persistance des objets posés** | Fusionner `opus/021-recettes-build` et `opus/021-objets-poses` dans `beta/0.1` après relecture. Sauvegarder les objets laissés au sol (`loosePickups`, ex. module `world` ou `items` versionné) pour qu’ils survivent au rechargement et au changement de jour. | Opus + relecture | Poser deux objets, en ramasser un, recharger, changer de jour : l’objet laissé au sol reste ramassable et le nouvel objet posé ne disparaît pas. Export/import et retour arrière préservés. |
| **0.2 · Contre-relecture & qualification complète** | Clore la contre-relecture Astra de `opus/020-b45-suites`. Relancer `npm run check`, `--set village` et `--set village-pages` **100 % verts d’un bout à l’autre** sur le build HTTPS du nouveau SHA, plus la cadence GPU libre sur `/`. | Opus / Codex / Astra | 100 % vert sur le build HTTPS sans patch local ; p95 ≤ 20 ms sur `/` (parvis jour/nuit, festival, trajet bourg–île sous la pluie). |
| **0.3 · Essais humains & réglages sensoriels** | Écouter et régler les 10 voix C5 (niveau, fatigue, mode muet). Faire jouer **3 personnes nouvelles** sans aide (objectif : ≥ 2/3 finissent le premier jour en ≤ 10 min). Vérifier un lecteur d’écran réel (VoiceOver) sur arrivée, poches, roue et Sucrophone. | Propriétaire + ajustements rapides | Compte-rendu des 3 essais ; toute impasse reproductible corrigée ; voix validées à l’oreille. |
| **0.4 · Accueil sans WebGPU & mise en ligne** | Vérifier l’écran explicatif propre si WebGPU est absent (navigateur non supporté, lien Studio ou aide claire). Déployer sur l’URL HTTPS publique avec revalidation HTML, conservation des assets hachés, page d’aide (où vit la sauvegarde, export, retour de bugs) et essai de rollback réel. | Propriétaire + Codex | URL publique vérifiée (Draco HTTP 200, `/#scene=…` vers Studio, export/import OK, rollback testé). |
| **0.5 · Hygiène dépôt & CI sans GPU** | Désigner une **branche d’intégration unique** (`beta/0.1` ramenée proprement sur la ligne principale) et mettre en place une CI qui lance `tsc` (×2), `npm test`, `verify-architecture`, `verify-dist` et les tests de migration sur chaque branche. | Opus / Codex | Chaque nouvelle PR/branche est contrôlée automatiquement sans intervention manuelle. |

---

### Jalon 1 — Bêta 0.2 (« Revenir demain et sentir le jeu »)

Objectif : transformer un bon premier jour en une **habitude quotidienne agréable** pendant la première semaine.

| Lot | Travail | Pilote | Critère de sortie |
| --- | --- | --- | --- |
| **1.1 · Intégrer F1 et D5** | Rebaser, relire et intégrer `codex/020-f1` (800 répliques) et `codex/020-d5` (Note de l’île par Calisson) sur la branche d’intégration unique. | Codex + Astra | 800 répliques actives en jeu sans répétition immédiate ; note de l’île cohérente avec la sauvegarde réelle ; `--set village` vert. |
| **1.2 · Terminer D3 (Gommettes) et régler l’équilibre** | Relire la règle `opus/020-d3`, livrer l’application Gommettes dans le Sucrophone, les notifications de validation et le comptoir de récompenses. Poser un **modèle économique** (revenus ~3 000 pépites/jour + gommettes) et ajuster les gains/prix. | Codex (UI) + Opus (équilibre) | 5 objectifs quotidiens visibles, validables et récompensés au clavier/doigt ; simulation 1 an verte ; aucun blocage ni inflation triviale. |
| **1.3 · H2 — Sons du monde** *(avancé)* | Sons procéduraux dans `jelly-sound.ts` / `packages/audio` : pas différenciés (herbe, sable, bois, pavé), plouf de la ligne, coup de filet/pelle/arrosoir, jingle de prise et de « nouveau ! », sons discrets d’UI. | Opus (écoute propriétaire) | Chaque geste de la section C a un retour sonore doux ; muet et volume respectés ; 0 allocation audio en fuite ; validé à l’oreille. |
| **1.4 · D4 — Déblocages de la première semaine** | Règle pure (`packages/sim`) puis écrans/scène : ouverture du musée après 5 dons, agrandissement de la boutique après un seuil d’achats, financement d’un premier pont et d’une rampe en pépites. | Opus puis Codex | Année simulée : chaque déblocage se franchit dans l’ordre prévu ; persistance et migration de sauvegarde vérifiées. |
| **1.5 · Mon adresse dehors (N06) & Mode Photo** | Choisir sa parcelle extérieure (`house-3` ou `house-4`), poser sa **plaque en lettres de gelée** (nom du joueur), choisir couleur de toit/porte et boîte aux lettres dédiée. Ajouter une appli **Photo** dans le Sucrophone (cadrage libre temporaire, choix d’expression de la gelée, export PNG). | Opus + Codex | La façade et la plaque survivent au rechargement et à l’export ; l’appli Photo produit un PNG propre sans casser la caméra de jeu. |
| **1.6 · Découper `village-session.ts`** | Extraire des adaptateurs par domaine (`pockets`, `dialogue`, `stickers`, `journey`, `world`) derrière une façade fine, afin d’éliminer la contention entre sessions parallèles. | Opus | Aucun lot UI ne bloque un lot moteur sur un fichier unique ; `verify-architecture` mis à jour. |

**Porte de sortie du Jalon 1 (Test du Jour 2)** : sur 3 joueurs ayant fait le Jour 1, chacun trouve une nouveauté en **moins d’une minute** au second lancement ; cadence ≤ 20 ms p95 maintenue sur `/`.

---

### Jalon 2 — Bêta 0.3 (« Chez soi & Le Musée vivant »)

Objectif : livrer le **cœur d’attachement** d’Animal Crossing — un vrai chez-soi, des salles de musée où admirer ses prises en gelée, la musique et un catalogue assez riche pour donner envie de décorer.

| Lot | Travail | Pilote | Critère de sortie |
| --- | --- | --- | --- |
| **2.1 · E1 — Gestionnaire de lieux** | Entrer par une porte, fondu, chargement d’une scène d’intérieur isolée, retour au pas de la porte exact. Isolation stricte des ressources GPU. | Opus | **100 allers-retours** sans fuite GPU (`verify-gpu-lifecycle` étendu) ni pic de compilation ; budget cadence tenu. |
| **2.2 · E2 & E3 — Maison en boîte à biscuits & agrandissements** | Intérieur sur grille, murs/sols en confiserie, placement/rotation des meubles, **rangement domestique** (coffre/placard), et **3 tailles d’agrandissement** payées en pépites sans intérêt ni échéance. | Opus puis Codex | Module de sauvegarde `home` ; meubles conservés lors des agrandissements ; survit au rechargement et à l’import/export. |
| **2.3 · E4 — Salles du musée** | Salles poissons, insectes, fossiles et plantes : chaque espèce donnée apparaît exposée dans un **bocal ou socle en gelée transmissive**, avec sa pancarte et la date de découverte. | Opus + Codex (données) | Toute espèce donnée est visible dans sa salle ; 0 régression de cadence dedans (≤ 20 ms p95). |
| **2.4 · E5 — Intérieurs des 10 habitants** | Dix intérieurs décrits en données (`packages/content`), cohérents avec le caractère de chaque voisin ; possibilité de rendre visite quand l’habitant est chez lui. | Codex | 10 intérieurs validés par schéma, visitables au clavier et au doigt. |
| **2.5 · H1 — Musique horaire** | 24 ambiances courtes synthétisées (une par heure, plus variante douce sous la pluie), dans l’esprit de `jelly-sound.ts` (aucun gros fichier, aucun droit tiers). | Opus (validation propriétaire) | Transition sans coupure au changement d’heure ; volume indépendant des voix/effets ; muet respecté. |
| **2.6 · Catalogue enrichi & confort de fabrication** | Porter le catalogue à **80+ objets/meubles** (parfums, glaçages et variantes de couleurs des kits existants), ajouter la **commande au catalogue** des objets déjà découverts, et permettre de fabriquer en puisant dans son rangement chez soi. | Codex + Opus | Aucun blocage de collection ; prix et recettes validés par `content-lint` et simulation économique. |

---

### Jalon 3 — Version 0.9 RC (« Une île vivante, unique et à soi »)

Objectif : donner toute sa **profondeur sociale**, sa **signature gelée** et sa **liberté créative** à l’île sur une année entière.

| Lot | Travail | Pilote | Critère de sortie |
| --- | --- | --- | --- |
| **3.1 · F2 & F3 — Mémoire, cadeaux signés & conversations** | Magasin de souvenirs datés (`packages/sim`), cadeaux signés par auteur, **6 mini-histoires de voisins** (plan 017 N03, dont *Réglisse garde une place*), et conversations spontanées entre deux habitants qu’on peut écouter (N04). | Opus puis Codex | Un voisin cite un don fait 3 jours plus tôt (jamais un fait absent) ; une conversation entre deux voisins observée en recette. |
| **3.2 · F4 & F5 — Visiteurs, rythmes hebdomadaires & vie du village** | Marchand de passage (N14), **cours des fèves de cacao le dimanche** (équivalent bourse aux navets), **concours de pêche classé** de Praline (N15), anniversaires, camping et départs **uniquement consensuels** (jamais de départ silencieux). | Opus puis Codex | Une semaine simulée voit chaque visiteur ; une année simulée garde la population à 10 sans départ surprise. |
| **3.3 · Signature Jelly (plan 018 : G01, G02, G05)** | **G01** : composer et offrir un mot en gelée (MERCI, SALUT, mot libre) ou en faire une enseigne exposée chez le voisin. **G02** : petit concert de 3 gouttes accordées pour créer sa **sonnette de maison** (lisible aussi sans son). **G05** : presser un cachet de confiseur sur un goûter ou une dalle. | Opus + Codex | Les 3 rituels persistent dans la sauvegarde, passent au clavier/doigt/muet, et nourrissent les souvenirs des voisins. |
| **3.4 · Quatre saisons complètes & fête préparée (plan 017)** | Ajouter les promenades **Fraise** (printemps) et **Citron** (été) à côté de Praliné et Givre, avec accès « promenade souvenir » depuis le carnet, plus une **fête saisonnière préparée ensemble** (N16) qui laisse une trace durable sur la place. | Codex + Opus | Les 4 saisons ont chacune leur changement visuel, leur rituel, leur souvenir et leur recette dédiée. |
| **3.5 · G1 à G4 — Façonner l’île** | **G1** : chemins posés tuile par tuile (préférés par la navigation des habitants). **G2** : ponts et rampes supplémentaires vers les plateaux. **G3** : planter et abattre des arbres fruitiers qui poussent en quelques jours. **G4** : licence de terraformation des berges et falaises avec reconstruction incrémentale par chunks. | Opus | Seuls les chunks modifiés sont reconstruits ; navigation A* atteint chaque plateau relié ; verger productif sur année simulée. |

**Porte de sortie 0.9 RC** : migration sans perte d’une vraie sauvegarde `beta/0.1` vers `0.9` ; simulation d’une année entière verte ; 0 défaut critique ouvert.

---

### Jalon 4 — Version 1.0 & Horizons (« Partager, emporter, durer »)

Objectif : ouvrir l’île aux autres et sortir du seul ordinateur desktop.

| Lot | Travail | Critère de sortie |
| --- | --- | --- |
| **4.1 · Cartes postales visitables sans serveur (N20)** | Exporter un instantané compressé de son île (chunks modifiés, meubles, maison, plaque, légende) dans un lien partageable. Ouvrir le lien lance une **visite en lecture seule** (façon « adresse de rêve ») sans jamais toucher à la sauvegarde locale du visiteur. | Un lien partagé ouvre l’île d’un autre joueur ; retour à son propre village intact au bit près ; aucun serveur requis. |
| **4.2 · Plateformes : PWA, Mobile WebGPU réel & Manette physique** | Manifeste PWA et cache hors-ligne propre ; qualification matérielle sur **iPhone et Android WebGPU réels** (budget **≤ 33,3 ms p95**, coût du rattrapage A6 mesuré, reprise après mise en arrière-plan, ergonomie tactile une main) ; qualification **manette physique** (Xbox, DualSense, Switch). | Recettes et premier jour validés sur téléphones et manette réels, pas seulement simulés. |
| **4.3 · Visites synchrones à deux (phase 7 du 019)** *(conditionnel)* | Seulement après traction de la 1.0 : petit relais WebSocket/WebRTC échangeant les commandes de la simulation déterministe. Deux joueurs se promènent ensemble, s’offrent un mot en gelée ou un objet, sans corrompre la sauvegarde hôte. | Session à deux stable avec reconnexion et sauvegarde hôte intacte après déconnexion. |
| **4.4 · Passerelle Studio ↔ Jelly World & emballage Desktop** | Permettre d’importer un motif/mot créé dans le Studio vers Jelly World (et d’ouvrir une scène du village dans le Studio). Si une sortie desktop/Steam est décidée, empaqueter dans une enveloppe Chromium (Tauri ou Electron) sans réécrire le moteur. | Aller-retour vérifié sans casser les liens de composition du Studio. |

---

## 4. Règles permanentes de qualité (non négociables)

Ces cinq garde-fous s’appliquent à chaque jalon :

1. **Zéro perte de données.** Tout nouvel état persisté (objet au sol, gommette, maison, souvenir, chemin, terraformation) est livré avec un test de **rechargement + changement de jour + export/import + migration depuis la version précédente**.
2. **Rien de punitif.** Une absence d’une semaine ou de trois mois ne détruit jamais une fleur, ne retire jamais d’amitié et ne fait jamais partir un voisin sans accord. Les saisons et événements passés restent rejouables.
3. **Budget de performance tenu à chaque jalon.** Mesure sur `/` à GPU libre (< 30 %) : **≤ 20 ms p95** sur le Mac de référence, **≤ 33,3 ms p95** dès qu’un mobile entre au périmètre. Toute passe visuelle ou nouvelle scène est mesurée avant fusion.
4. **Accessibilité réelle, pas déclarative.** Tout nouvel écran fonctionne au clavier, au doigt (≥ 320 px de large), à la manette, sous « Mouvement réduit », en mode muet (signes visuels pour les indices sonores) et avec lecteur d’écran.
5. **Preuves honnêtes.** Un contrôle non mesuré ou une écoute non faite restent écrits comme tels. On n’affaiblit jamais une assertion pour faire passer une suite au vert.

---

## 5. Décisions attendues du propriétaire

Ces cinq arbitrages débloquent directement les jalons 0 à 2 :

| # | Décision | Recommandation | Impact |
| --- | --- | --- | --- |
| 1 | **Fusionner `opus/021-objets-poses` (et `recettes-build`) dans `beta/0.1` + sauvegarder les objets laissés au sol avant ouverture ?** | **Oui aux deux.** Sans sauvegarde de `loosePickups`, le bouton « Poser » perd encore des objets au rechargement. | Débloque Jalon 0 (`beta/0.1`) |
| 2 | **Où publier `beta/0.1` (hébergement HTTPS, domaine, canal de retours des joueurs) ?** | Hébergement statique HTTPS simple avec revalidation du HTML et conservation des assets hachés pour rollback. | Débloque la sortie publique `beta/0.1` |
| 3 | **Qui fait l’écran des Gommettes (D3) et qui relit F1/D5 ?** | Codex Sol pour l’écran D3 (sa zone UI), Astra pour les relectures de F1, D5, `021-objets-poses` et `020-d3`. | Débloque Jalon 1 (`beta/0.2`) |
| 4 | **Musique horaire (H1) : 100 % synthétisée ou boucles audio composées ?** | **Synthétisée** (comme `jelly-sound.ts`), pour garder un poids minimal et zéro dépendance de droits, avec écoute humaine à chaque réglage. | Prépare Jalon 2 (`beta/0.3`) |
| 5 | **Cible mobile réel (iPhone/Android) : dès `beta/0.2` ou à partir du Jalon 4 ?** | **Desktop Chrome/Edge en bêta 0.1–0.3**, puis qualification mobile réelle dédiée au Jalon 4 (tout en gardant la mise en page 320 px propre en continu). | Évite de diluer la vitesse sur la maison et le contenu |

---

## 6. Prochaine action immédiate (ordre conseillé)

1. Valider la fusion de `opus/021-objets-poses` dans `beta/0.1` et ajouter la persistance des objets laissés au sol (`loosePickups`).
2. Relire et requalifier le nouveau SHA (`--set village` 100 % vert sur build HTTPS + cadence sur `/`).
3. Écouter les voix C5 et lancer le **test des 10 minutes** avec trois nouveaux joueurs.
4. Mettre `beta/0.1` en ligne, activer la CI sans GPU, puis enchaîner sur le **Jalon 1 (`beta/0.2`)** : fusion de F1 et D5, écran Gommettes (D3), sons du monde (H2) et déblocages (D4).

## 7. Économie de la branche d’intégration

Projection pour un joueur assidu sur l’hypothèse A4 de 3 000 pépites par jour, avant toute autre dépense. Les durées indiquent le temps d’épargne et excluent les conditions de déblocage.

| Dépense | Prix en pépites | Jours de revenu brut |
| --- | ---: | ---: |
| Pont | 4 500 | 1,5 |
| Rampe | 6 000 | 2 |
| Licence de terraformation | 12 000 | 4 |
| Trois agrandissements successifs | 6 000 / 15 000 / 30 000 | 2 / 5 / 10 |

Les sept meubles du comptoir coûtent ensemble 288 gommettes. À six gommettes par journée complète, il faut 48 journées pour obtenir les sept, avant les primes de palier. Ces durées théoriques restent à confronter aux parties jouées.
