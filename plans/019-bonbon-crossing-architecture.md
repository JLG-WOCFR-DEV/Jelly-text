# 019 — Un vrai Animal Crossing au pays du bonbon : bilan, plan et architecture

24 octobre 2026. Demande du propriétaire : « je veux un Animal Crossing dans l'univers du bonbon, avec les mêmes fonctionnalités qu'Animal Crossing. Refais le plan et l'architecture logicielle. Dis-moi si on doit passer à l'Unreal Engine. »

Lecture du dépôt à `68a65b5` : plans 013 à 018, bilan du village (V0–V9), recettes de l'herbier et du givre, `src/village/*`, `src/runtime.ts`, `src/sdf/gpu-field.ts`, `docs/hybrid-physics.md`. Les mesures citées sont celles des recettes consignées, pas une nouvelle mesure.

> **État au 28 octobre 2026.** « En bref » et les sections 1 à 7 décrivent le point de départ du 24 octobre : six habitants dont trois dehors, un diorama unique, un jeu greffé sur l'éditeur. Les phases 0 à 2 ont changé cela. Pour l'état courant, lire la section [État](#état).

## En bref

1. **Ce qui existe est une bonne maquette de la boucle quotidienne**, pas encore un Animal Crossing. Presque tous les verbes sont là (ramasser, pêcher, secouer, vendre, fabriquer, installer, parler, courrier), dans un seul diorama, avec six habitants dont trois dehors au plus. En systèmes, on couvre environ un tiers du jeu de référence ; en contenu, quelques pour cent.
2. **Trois limites de structure empêchent d'aller plus loin**, quel que soit le contenu ajouté :
   - **le coût d'un personnage** : chaque gelée est une cage XPBD à 240 Hz plus une surface SDF re-polygonisée sur GPU. Trois habitants dehors tiennent tout juste (p95 18,3 ms pour un budget de 16,7 ms) ; Animal Crossing en promène dix, plus les visiteurs ;
   - **le monde est un décor figé** : un diorama Blender à lumière cuite par Cycles. Pas de grille de terrain, pas de terraformation, pas d'agrandissement, des saisons seulement en surcouche ;
   - **le jeu est greffé sur un éditeur** : barre Toucher / Incarner / Ajouter / Exporter, document avec annuler/refaire et lien de partage qui transportent les meubles et les habitants. Dans Animal Crossing, la sauvegarde *est* le monde.
3. **Pas de passage à l'Unreal Engine.** Le goulot n'est pas le moteur mais notre architecture et notre pipeline de gelée, qui nous suivraient dans Unreal. Unreal supprimerait le web et le lien de partage, obligerait à réécrire toute la signature gelée, et rendrait le travail des agents (Codex, Grok, Claude) bien moins efficace sur des assets binaires. Détails et critère de réexamen à la [section 5](#5-faut-il-passer-à-lunreal-engine-non).
4. **La suite** : une refonte d'architecture dans la pile actuelle (TypeScript, Three.js WebGPU, Blender scripté), en huit phases avec un critère de sortie mesurable chacune. La phase 0 sépare le jeu de l'éditeur sans rien perdre de l'existant.

## 1. Bilan : ce qu'on a, face à Animal Crossing

Légende : ✅ présent et jouable · 🟡 amorcé, en deçà du modèle · ❌ absent.

### Monde, temps et déplacement

| Fonction d'Animal Crossing | État dans Jelly Text | |
| --- | --- | --- |
| Île explorable de plusieurs zones, plage, falaises, rivières | Un diorama unique (`TOWN_SCALE` 1,8), une rivière rose, deux ponts | 🟡 |
| Caméra qui suit le joueur, monde « courbé » | Caméra orbitale de l'éditeur ; la marche suit l'axe de la caméra | 🟡 |
| Terraformation (falaises, rivières, chemins) | — | ❌ |
| Horloge réelle, nouveau jour | Heure réelle, bascule à 5 h, graine du jour déterministe | ✅ |
| Météo | Pluie de vermicelles un jour sur dix | 🟡 |
| Saisons qui changent le monde | Promenades du praliné et du givre, sans palette saisonnière du village | 🟡 |
| Étoiles filantes, anniversaires, jours fériés | — | ❌ |

### Habitants

| Fonction | État | |
| --- | --- | --- |
| Dix habitants, huit types de personnalité | Six habitants, une personnalité chacun, trois dehors au plus | 🟡 |
| Emplois du temps, promenades | Navgrid A*, horaires par personnalité, retour le soir | ✅ |
| Dialogues riches, souvenirs | Une trentaine de variantes par voisin (`lines.ts` fait 5 Ko pour les six) | 🟡 |
| Amitié, cadeaux, demandes | Cinq cœurs, deux demandes répétitives, cadeaux génériques | 🟡 |
| Courrier | Une lettre par jour | ✅ |
| Arrivées, départs, camping | — | ❌ |
| Visiter la maison d'un habitant | — | ❌ |
| Conversations entre habitants | — | ❌ |

### Collecte, nature et collection

| Fonction | État | |
| --- | --- | --- |
| Ramassage quotidien | 12 à 16 trouvailles, onze sortes | ✅ |
| Pêche avec table par saison, heure, lieu et taille d'ombre | Quatre prises, pas de table saisonnière | 🟡 |
| Insectes (environ 80 espèces) | Lucioles la nuit, une espèce | 🟡 |
| Fossiles, coquillages, plongée | Un trésor par jour à la pelle | 🟡 |
| Arbres fruitiers, abattre, frapper les rochers | Secouer la barbe à papa | 🟡 |
| Planter, faire pousser, croiser les fleurs | Proposé (N08), non fait | ❌ |
| Encyclopédie | Bonbonthèque et carnet | ✅ |
| Musée qui expose les collections | — | ❌ |

### Économie, fabrication, aménagement

| Fonction | État | |
| --- | --- | --- |
| Monnaie, vente, objet du jour | Pépites, bonus de 20 % | ✅ |
| Boutique qui tourne | Quatre objets et une recette par jour | ✅ |
| Bourse aux navets, Miles, prêts | — | ❌ |
| Atelier, recettes | 18 meubles et 3 outils (des centaines dans le modèle) | 🟡 |
| Usure des outils, variantes de couleur, personnalisation | — | ❌ |
| Aménager dehors | Grille de 5 cm, rotation, collisions, annuler | ✅ |
| Maison du joueur, intérieurs, agrandissements | — | ❌ |
| Note du village, concert de récompense | — | ❌ |

### Joueur, social, événements

| Fonction | État | |
| --- | --- | --- |
| Avatar personnalisable, vêtements | Fantôme bleu fixe ; formes et parfums existent pour les mascottes | 🟡 |
| Réactions, gestes | Humeurs et visage expressifs | 🟡 |
| Appareil photo | Export d'images et de vidéos | ✅ |
| Téléphone (hub des applications) | Panneaux d'éditeur | 🟡 |
| Motifs personnalisés | — | ❌ |
| Visiteurs spéciaux (marchands, artistes) | — | ❌ |
| Fêtes saisonnières, concours | Marché du dimanche, fête des lucioles, concours sans classement | 🟡 |
| Musique d'ambiance, musicien | Synthèse d'ambiance | 🟡 |
| Multijoueur, visites, adresse de rêve | Lien de partage de composition (visite figée) | 🟡 |
| Manette | Clavier, souris, doigt ; pas d'API Gamepad | ❌ |
| Accueil, tutoriel, déblocages progressifs | — | ❌ |

### Ce qui est solide et doit être gardé

- **La logique de jeu pure** (`src/village/*`) : sans DOM ni three, déterministe par graine du jour, testée sur CPU, y compris une année simulée. C'est exactement la bonne base.
- **La signature** : la matière gelée, les lettres, les humeurs. Aucun jeu du genre ne l'a ; c'est ce qui distingue le projet d'un clone.
- **L'accessibilité** (clavier complet, lecteur d'écran, mouvement réduit, « Moins de réflexes ») : supérieure au modèle.
- **Le pipeline d'assets scripté** (Blender en ligne de commande, la source est le script), les recettes Chrome et la discipline de mesure.
- **Le déchargement en Worker** (placement de l'herbier) : un modèle à généraliser.

### La dette qui bloque

| Problème | Constat | Conséquence |
| --- | --- | --- |
| Coût par personnage | XPBD à 240 Hz + champ SDF par briques ; `GPU_MAX_BODIES = 32` ; p95 33 → 18 ms seulement après le masque par brique (`dc6125c`) | Plafond de 3 habitants ; ni visiteurs, ni foule de fête, ni téléphone réel à l'aise |
| Monde figé | Diorama Blender, lightmap Cycles jour et nuit | Ni terraformation, ni île plus grande, ni saisons repeintes, ni intérieurs |
| Jeu dans un éditeur | Le village est un mode de la composition ; annuler/refaire et le lien de partage portent meubles et habitants | Modèle mental confus (annuler un achat ?), chrome d'éditeur à l'écran, chaque fonction doit négocier avec l'enregistrement, la relecture et l'export |
| Monolithe | `src/runtime.ts` : 100 Ko, 1 100 lignes très longues | Point de contention pour tous les lots ; difficile à tester par morceaux |
| Contenu dans le code | Prix, recettes (`sugar: 3 + i % 3`), répliques en tableaux TypeScript compacts | Impossible d'atteindre des centaines d'objets et de répliques sans pipeline de contenu |
| Sauvegarde à plat | Une clé `localStorage`, un objet qui grossit à chaque fonction (`herbarium`, `frost` à la racine) | Migrations de plus en plus risquées ; pas d'emplacements, pas d'export, pas de nuage |
| Tests en chaîne | Plus de 100 scripts enchaînés dans `package.json`, recettes de 15 à 20 minutes | Boucle de retour lente ; aucun parallélisme |
| Règle « lecture seule » | Toute interaction physique nouvelle (s'asseoir, porter) attend Claude | Goulot organisationnel au lieu d'une API claire |

## 2. Vision cible : Bonbon Crossing

On garde la promesse d'Animal Crossing : un lieu à soi, des voisins qu'on aime, un temps réel qui donne envie de revenir, rien de punitif. On la traduit dans la confiserie, et on la signe avec la gelée et les lettres.

| Pilier d'Animal Crossing | Traduction bonbon | Signature Jelly Text |
| --- | --- | --- |
| L'île qu'on façonne | Une île sucrée en tuiles : plage de sucre glace, falaises de nougat, rivières de sirop | Les chemins et les berges gardent l'empreinte des gelées qui passent |
| Les voisins | Dix habitants en gelée, huit caractères bonbon (doux, grognon, sportif, snob, gourmand, curieux, rêveur, farceur) | Ils fusionnent quand ils se font un câlin, tremblent de rire, fondent au soleil |
| La collection et le musée | Bonbonthèque-musée : poissons de sirop, insectes de sucre, fossiles de nougat, œuvres en sucre tiré | Les spécimens sont exposés dans des bocaux de gelée transmissive |
| La maison | Une boîte à biscuits qu'on agrandit en pépites | Les lettres du nom du joueur deviennent la plaque de la porte |
| L'économie | Pépites, cours des fèves de cacao (bourse aux navets), Miles → « Gommettes » | — |
| Le temps | Quatre saisons de saveur (plan 017), météo de confiserie, fêtes | La gelée réagit à la température : plus ferme en givre, plus molle en été |
| Le social | Cartes postales visitables, puis visites synchrones | Offrir un mot en gelée (plan 018) |

## 3. Architecture logicielle cible

### Principes

1. **Le jeu et l'éditeur sont deux applications.** Le jeu est ce que le joueur lance. L'éditeur actuel devient le **Studio** : un outil d'auteur pour composer les lieux, régler la matière et produire le contenu. Ils partagent les paquets, pas l'interface.
2. **La simulation est pure, déterministe et pilotée par des commandes.** Aucun `Math.random()`, aucun DOM, aucun three. Le joueur, l'UI et plus tard le réseau envoient des commandes ; la simulation produit un état et des événements. Les tests rejouent des commandes ; le multijoueur en profitera.
3. **Le contenu est de la donnée.** Objets, créatures, habitants, recettes, répliques, saisons et événements vivent dans des fichiers validés par schéma (`effect/Schema`, déjà en dépendance). Ajouter un poisson ne touche pas au code.
4. **Le monde est une grille de tuiles en tranches (chunks).** Terrain, eau, chemins, falaises et objets posés sont des couches de données ; le rendu en dérive. La terraformation et les saisons deviennent possibles.
5. **La gelée a des niveaux de détail.** La gelée complète (XPBD + SDF) est réservée à ce qui est proche et en interaction ; le reste est une gelée « légère » instanciée, au même aspect.
6. **La sauvegarde est le monde.** Elle appartient au jeu, par module, versionnée, dans IndexedDB. L'annulation n'existe que dans une session d'aménagement.
7. **Texte d'abord.** Tout reste lisible et diffable (code, données, scripts Blender), pour que les agents travaillent bien.

### Découpage en paquets

```
apps/
  game/            Le jeu : démarrage, écrans, HUD, « Sucrophone » (le téléphone)
  studio/          L'éditeur Jelly Text actuel, devenu outil d'auteur
packages/
  sim/             Simulation pure : entités, systèmes, commandes, événements
  content/         Schémas et données : objets, créatures, habitants, répliques, saisons
  world/           Grille de tuiles, chunks, terraformation, navgrid, placement
  save/            Sauvegarde par module, migrations, IndexedDB, export de fichier
  jelly/           Moteur gelée : XPBD, SDF GPU, niveaux de détail (ex-physics, sdf, engines)
  render/          Three.js WebGPU : terrain, instanciation, lumière temps réel, saisons, caméra
  audio/           Ambiances, musique, effets
  ui/              Composants accessibles partagés (dialogue, inventaire, feuilles du bas)
  net/             Plus tard : cartes postales, visites
tools/
  blender/         Scripts de kit (candy_kit.py, objets, intérieurs)
  content-lint/    Cohérence du contenu (prix, saisons, références croisées)
  recettes/        Parcours Chrome et mesures
```

Règles de dépendance : `sim`, `content`, `world` et `save` n'importent ni DOM ni three. `render`, `jelly` et `audio` lisent l'état de `sim` mais ne l'écrivent jamais. `apps/*` assemblent. Ces règles sont vérifiées par un test d'imports.

### La simulation

```
                commandes (joueur, UI, réseau)
                          │
                          ▼
  ┌──────────────────── sim (pas fixe 30 Hz) ────────────────────┐
  │  Horloge · Saison · Météo                                     │
  │  Agenda des habitants → Déplacement (navgrid) → Interaction   │
  │  Inventaire · Économie · Fabrication · Usure                  │
  │  Croissance (plantes, arbres, fleurs) · Apparitions (créatures)│
  │  Collection · Musée · Courrier · Relations et souvenirs       │
  │  Histoires et demandes · Événements · Visiteurs · Progression │
  └───────────────┬───────────────────────────────┬──────────────┘
                  │ état (lecture seule)           │ événements
                  ▼                                ▼
       render · jelly · audio · ui               save (débounce)
```

- **Entités et composants**, sans framework lourd : `Position`, `Habitant`, `ObjetPosé`, `Créature`, `Plante`, `Inventaire`, `Affordance`… Un système est une fonction `(état, dt, rng) → changements`.
- **Graine** : on garde `hash(dayKey + id)` pour le quotidien, et un générateur dérivé par système pour le reste. Une journée rejouée donne le même résultat.
- **Rattrapage d'absence** : chaque système sait avancer de N jours sans simuler chaque minute (une plante va jusqu'à « mûre » et s'arrête, comme le prévoit le plan 017).
- **Le verbe contextuel** (déjà amorcé avec le bouton Action) devient un résolveur unique : chaque entité expose ses affordances ; le résolveur choisit selon la distance, l'orientation, l'outil en main et la priorité.
- **Les souvenirs** : un magasin de faits datés (« a offert le banc à Réglisse le 12 »). Les répliques et les histoires les interrogent par condition. C'est ce qui rend N01, N03 et N05 possibles proprement.

### Le contenu

- Un fichier par famille : `items`, `critters` (mois, heures, lieu, rareté, taille d'ombre, prix), `villagers` (caractère, goûts, maison, forme, parfum), `dialogue` (conditions → répliques, avec rotation sans répétition), `recipes`, `seasons`, `events`, `visitors`.
- Validation au chargement et en test ; `content-lint` vérifie les références croisées, l'équilibre des prix (simulation de sept jours déjà écrite) et qu'aucune collection ne dépend d'un tirage introuvable.
- Le Studio peut éditer ce contenu plus tard ; au début, ce sont des fichiers JSON écrits à la main ou par les agents.

### Le monde

- **Grille** : une tuile = un emplacement d'objet. Couches : altitude (trois niveaux de falaise), eau, chemin, objet, sol saisonnier. Chunks de 16 × 16 tuiles, chargés autour de la caméra.
- **Terrain procédural** à partir de la grille (falaises, berges, plage), habillé par le kit Blender instancié. La terraformation modifie la grille et ne reconstruit que les chunks touchés.
- **Lumière temps réel** : soleil directionnel avec ombres, ciel hémisphérique par heure et saison, occlusion de contact. L'occlusion est précuite par objet du kit, pas par décor. La lightmap Cycles reste pour les dioramas du Studio.
- **Saisons** : palettes et variantes de matériaux par saison, posées par couche ; pas de nouveau modèle quand c'est une question de couleur.
- **Lieux séparés** : extérieur, intérieurs de maisons, musée, boutiques. Un gestionnaire de scènes charge un lieu à la porte, avec un fondu.
- **Caméra de jeu** : inclinée, qui suit le joueur, avec la courbure de monde d'Animal Crossing en shader de sommets. L'orbite libre reste au Studio et au mode photo.

### Les personnages en gelée à l'échelle

| Niveau | Qui | Physique | Surface |
| --- | --- | --- | --- |
| Gelée complète | Joueur, interlocuteur, deux voisins les plus proches | Cage XPBD actuelle à 240 Hz, contacts, fusion | SDF GPU actuel |
| Gelée légère | Les autres habitants et visiteurs visibles | Un ressort amorti par personnage, sur CPU, à 60 Hz | Maillage précalculé de la forme, déformé en shader, instancié par forme |
| Endormie | Hors champ ou à la maison | Aucune | Aucune |

Le passage d'un niveau à l'autre se fait par distance, avec un fondu croisé court. Le maillage précalculé vient du même SDF que la gelée complète, donc l'aspect est le même. Cible : dix habitants, deux visiteurs et le joueur, p95 ≤ 16,7 ms sur le Mac de référence et ≤ 33 ms sur un iPhone réel.

### La sauvegarde

- Un module par système, chacun avec sa version et ses migrations ; un en-tête commun (jour, version du jeu).
- IndexedDB (le code d'IndexedDB de la bibliothèque existe déjà), sauvegarde automatique après les événements, export et import d'un fichier.
- Migration depuis `jelly-village-v1` : pépites, poches, collection, amitiés, recettes, courrier, herbier et givre sont repris. Les meubles posés passent du document de composition à la grille du monde.
- **Carte postale** : un instantané compressé du monde (chunks modifiés, apparence) ouvert en visite en lecture seule. C'est l'héritier direct du lien de partage.

### Les tests

- Un vrai lanceur (`node --test`, en parallèle) à la place de la chaîne de `package.json`.
- Trois étages : tests unitaires de `sim`, `world`, `content` et `save` (secondes) ; simulation sans rendu d'une année accélérée avec des joueurs scriptés (minutes) ; quelques parcours Chrome de bout en bout et mesures de performance par lieu.
- Un test d'architecture interdit les imports DOM ou three dans les paquets purs.

### Correspondance avec le code actuel

| Aujourd'hui | Demain |
| --- | --- |
| `src/village/*` (logique) | `packages/sim` (systèmes) et `packages/content` (tableaux en données) |
| `src/village/navgrid.ts`, `placement.ts` | `packages/world` |
| `src/village/store.ts` | `packages/save`, module par module |
| `src/physics/*`, `src/sdf/*`, `src/engines/*` | `packages/jelly`, avec une API publique au lieu d'une règle de lecture seule |
| `src/graphics/*` | `packages/render` ; `town-*` et la cuisson restent au Studio |
| `src/runtime.ts` | Découpé : boucle de jeu (`apps/game`), boucle d'éditeur (`apps/studio`), ports vers `jelly` |
| `src/ui/*` | `packages/ui` (partagé), HUD du jeu, panneaux du Studio |
| `src/services/*` | Selon l'usage : capture et vidéo au Studio et au mode photo, défis et coach au jeu |

## 4. Plan en huit phases

Chaque phase se termine par un critère vérifiable. Les tailles sont relatives, comme au plan 017.

### Phase 0 — Séparer le jeu de l'éditeur · moyen

- Créer `apps/game`, `apps/studio`, `packages/sim`, `packages/content`, `packages/save` en déplaçant le code existant, sans le réécrire.
- Sortir les tableaux de `economy.ts`, `catalogue.ts`, `lines.ts`, `residents.ts` en données validées.
- Sauvegarde v2 en IndexedDB avec migration depuis `jelly-village-v1`.
- Lanceur de tests et test d'architecture.
- **Sortie** : le village actuel tourne dans `apps/game` sans chrome d'éditeur, avec toutes ses fonctions (herbier et givre compris) ; le Studio garde les siennes ; `npm run check` vert ; une sauvegarde v1 réelle est migrée sans perte.

### Phase 1 — Dix habitants en gelée · grand

- Gelée légère instanciée et niveaux de détail dans `packages/jelly`.
- Pas de simulation à 30 Hz découplé du rendu.
- **Sortie** : dix habitants dehors et le joueur, p95 ≤ 16,7 ms sur le Mac de référence, ≤ 33 ms sur un iPhone réel ; aucune différence visible de matière à moins de 1 m.

### Phase 2 — L'île en tuiles · grand

- Grille et chunks, terrain procédural habillé par le kit, plage et falaises, lumière temps réel, palettes de saison, caméra de jeu courbée, manette.
- La ville actuelle est reconstruite comme un quartier de l'île à partir de `layout.json`.
- **Sortie** : une île d'au moins quatre fois la ville actuelle, parcourue au clavier, au doigt et à la manette ; poser un meuble n'importe où sur la terre ferme ; quatre saisons visibles ; budget de la phase 1 tenu.

### Phase 3 — Collecter et exposer · grand

- Tables de créatures (poissons de sirop, insectes de sucre, fossiles de nougat, coquillages) par saison, heure et lieu ; ombres de taille ; plongée plus tard.
- Arbres qui poussent, fruits, frapper les rochers ; jardin et croisement de fleurs (N08).
- Usure des outils ; Bonbonthèque-musée avec salles et conservateur.
- **Sortie** : une année simulée sans rendu remplit le musée sans espèce introuvable ; au moins 30 poissons, 30 insectes et 20 fossiles en données.

### Phase 4 — Chez soi · grand

- Maison du joueur sur `house-3` ou `house-4` (N06), puis intérieur en boîte à biscuits (N07), agrandissements payés en pépites.
- Aménagement intérieur, murs et sols, catalogue des objets déjà possédés, variantes de couleur.
- Intérieurs des habitants visitables.
- **Sortie** : entrer, aménager, ressortir sans à-coup ; la maison survit à la migration et à la carte postale.

### Phase 5 — Des voisins qui vivent · grand

- Huit caractères, souvenirs et histoires (plan 017, N01 à N05), conversations entre voisins (N04).
- Arrivées et départs, anniversaires, visiteurs (marchand de passage N14, et d'autres).
- Fêtes saisonnières préparées ensemble (N16), concours de pêche classé (N15), musique.
- **Sortie** : dix voisins avec au moins 80 répliques chacun et une histoire complète ; aucune réplique ne cite un fait absent de la sauvegarde.

### Phase 6 — Le joueur et la progression · moyen

- Accueil et tutoriel, déblocages progressifs (boutique qui grandit, musée, licence de terraformation), note du village.
- Personnalisation de l'avatar compatible avec le plan 004 (visage sans accessoire) : forme, parfum, nappage, motifs de matière.
- Éditeur de motifs, réactions, mode photo, Sucrophone.
- **Sortie** : un nouveau joueur comprend la boucle en dix minutes, sans aide extérieure, au clavier comme au doigt.

### Phase 7 — Visites · grand

- Cartes postales visitables (N20), puis visites synchrones à deux par un petit serveur de relais (WebRTC ou WebSocket).
- La simulation déterministe permet de n'échanger que des commandes.
- **Sortie** : deux joueurs se promènent sur la même île, posent un objet chacun, et la sauvegarde de l'hôte reste cohérente après déconnexion.

### Phase 8 — Plateformes · moyen

- Application web installable, téléphone réel, manette ; version Steam dans une enveloppe Chromium (Tauri ou Electron) si le propriétaire le souhaite.
- **Sortie** : mêmes recettes vertes sur Mac, Windows, iPhone et Android réels.

Les plans 017 et 018 restent valides : leurs idées s'insèrent dans les phases 3, 5 et 6. L'herbier et le givre sont repris tels quels à la phase 0.

## 5. Faut-il passer à l'Unreal Engine ? Non.

| Critère | Rester sur TypeScript et Three.js WebGPU | Passer à Unreal |
| --- | --- | --- |
| Plateforme | Web, téléphone, lien de partage ; Steam possible par enveloppe | Plus d'export web depuis UE 4.24 ; le lien de partage disparaît |
| Signature gelée | Elle existe, mesurée, optimisée | Tout à réécrire (XPBD, SDF par briques, polygonisation GPU) en C++ et HLSL |
| Goulot réel | Architecture et coût par personnage : ce plan les traite | Les mêmes problèmes, dans un moteur nouveau |
| Besoins visuels | Petit monde stylisé ; Three.js suffit | Nanite et Lumen inutiles ici, et coûteux sur téléphone et consoles légères |
| Travail avec les agents | Code, données et scripts en texte, tests CPU, recettes Chrome | Blueprints et assets binaires, compilations C++, éditeur graphique : les agents y sont bien moins efficaces |
| Poids | Quelques Mo de JS et d'assets | Plusieurs centaines de Mo sur mobile |
| Ce qu'Unreal apporterait | — | Streaming de grands mondes, outillage d'animation et de niveaux pour une équipe d'artistes, chemin vers les consoles |

Ce qu'Unreal apporterait ne correspond pas à ce projet : un petit monde stylisé, une équipe d'une personne avec des agents, une signature technique maison. Animal Crossing lui-même tourne sur un matériel modeste avec le moteur maison de Nintendo. Des jeux web ont d'ailleurs fini sur Steam et sur consoles (CrossCode, Vampire Survivors).

**Critère de réexamen.** On rouvre la question seulement si l'une de ces deux conditions est vraie :
- la cible prioritaire devient une sortie commerciale sur consoles plutôt que le web ;
- à la fin de la phase 2, l'île et dix habitants ne tiennent pas 30 images par seconde sur un iPhone réel malgré les niveaux de détail.

Même dans ce cas, comparer d'abord **Godot 4** (scènes en texte, léger, export mobile) et **Unity** (consoles, WebGPU en cours) : ils correspondent mieux à un jeu douillet stylisé qu'Unreal. La logique pure (`sim`, `content`, `world`, `save`) se porterait le plus facilement ; c'est une raison de plus de la séparer dès la phase 0.

## 6. Décisions qui reviennent au propriétaire

1. **Plateforme prioritaire** : web et téléphone (recommandé), ou Steam et consoles.
2. **Identité du produit** : `AGENTS.md` décrit encore « un terrain de jeu de lettres en gelée ». Le jeu devient-il le produit, et le Studio un outil ? Faut-il un nouveau nom ?
3. **Avatar** : quelle personnalisation, sachant que le plan 004 exclut les accessoires du visage.
4. **Multijoueur** : cartes postales seulement, ou visites synchrones (qui demandent un serveur).
5. **Règle de lecture seule** de la physique pour Codex : la remplacer par l'API publique de `packages/jelly`.

## 7. Première étape

Démarrer la phase 0 dans une branche dédiée, en lots d'un commit chacun : (1) paquets et test d'architecture, (2) contenu en données, (3) sauvegarde v2 et migration, (4) `apps/game` sans chrome d'éditeur, (5) `apps/studio`, (6) lanceur de tests. Aucun lot ne change le comportement visible du village ; les recettes `village` restent vertes à chaque commit.

## État

| Phase | État |
| --- | --- |
| 0 — Séparer le jeu de l'éditeur | Livrée le 25 octobre 2026 sur `claude/019-phase0`, un commit par lot (voir ci-dessous), fusionnée dans `codex/grok-g10-a11y` (`cd8abb7`) |
| 1 — Dix habitants en gelée | Livrée sur Mac le 26 octobre 2026 sur `claude/019-phase1`, fusionnée dans `codex/grok-g10-a11y` (`55c4507`) ; mesure sur iPhone réel à faire par le propriétaire (voir ci-dessous) |
| 2 — L'île en tuiles | Livrée le 27 octobre 2026 sur `claude/019-phase2` (voir ci-dessous), fusionnée dans `codex/grok-g10-a11y` (`5796032`) ; habillage de l'île fusionné (`eb0d1e5`) |
| 3 — Collecter et exposer | Livrée le 10 novembre 2026 : lots 1 à 7 sur `claude/019-collecte`, lots 8 à 10 sur `opus/020-a4` (plan 020, lot A4), fusionnés dans `claude/019-collecte` le 10 novembre (`3a1d36c`), où les 24 recettes du village sont vertes. Critère de sortie tenu : une année simulée remplit le musée le 2 septembre, 34 poissons, 35 insectes et 22 fossiles en données. Les quatre recettes rouges du lot 10 sont réglées par les lots A1 et A2 du plan 020 |
| 4 à 8 | Proposées |

Hors phases : `src/runtime.ts` est découpé en partie et fusionné (`196972e`). Les trois défauts de sauvegarde relevés par l'audit du 28 octobre sont corrigés sur `claude/019-collecte` (voir « Audit du 28 octobre 2026 », en fin de document).

### Phase 0, lot par lot

| Lot | Commit | Résultat |
| --- | --- | --- |
| 1 — Paquets et test d'architecture | `59548a3` | `packages/sim` et `packages/world` ; `verify-architecture` compile les paquets sans DOM et contrôle le sens des dépendances. Fuite `KeyboardEvent` corrigée dans `src/explore.ts` |
| 2 — Contenu en données | `30852b8` | Objets, prix, meubles, recettes, habitants, répliques en JSON validés par `effect/Schema` ; tables dérivées identiques à l'octet près |
| 3 — Sauvegarde v2 | `3613e11` | IndexedDB, un module versionné par système, migration de `jelly-village-v1` (laissée intacte), export et import d'un fichier |
| 4 — `apps/game` | `b572ac8` | Village plein écran, joueur incarné, sans outils d'édition, sur `/apps/game/` ; recette `game` verte en développement et sur le build |
| 5 — `apps/studio` | `ae295e8` | L'éditeur devient une application ; aucune application n'importe l'autre |
| 6 — Lanceur de tests | `75832b4` | 103 tests CPU en parallèle : 12 s au lieu de 36 s |

**Critères de sortie.** Le village tourne dans `apps/game` sans chrome d'éditeur ; le Studio garde ses fonctions ; `npm run check` est vert ; une vraie sauvegarde v1 est migrée sans perte (vérifié dans Chrome).

**Écarts et limites.**
- La racine reste l'éditeur : les recettes Chrome passent par ses outils. Ouvrir le jeu à la racine reste une décision à prendre.
- Le jeu monte encore l'interface d'éditeur et la cache par son profil ; `src/runtime.ts` n'est pas découpé. Le découpage se fera avec la boucle de simulation à 30 Hz de la phase 1. *Mise à jour : `runtime.ts` est découpé en partie le 27 octobre 2026 ; voir « Découpage de `src/runtime.ts` » après la phase 2.*
- Les meubles posés vivent dans le brouillon de composition commun aux deux pages, pas dans la sauvegarde : ils la rejoindront avec l'île en tuiles (phase 2).
- Les demandes du jour, le courrier et les ouvertures de réplique restent du code dans `sim`.
- La recette `village-performance` échoue sur la nuit Équilibrée (p95 32 à 33 ms) ; le commit de départ `68a65b5` échoue de la même façon dans les mêmes conditions. Ce n'est pas une régression de la phase 0, mais le budget n'est pas tenu sur cette machine chargée : à reprendre en phase 1.

### Phase 1, mesure de départ et lots

Mesure du 26 octobre 2026 avec `scripts/profile-village.mjs` (village frais, qualité Équilibrée, 1280 × 860, Mac de référence chargé à 11-13 de charge moyenne). Les temps sont des temps CPU par image, médiane / p95, en millisecondes ; l'image est l'intervalle entre deux rafraîchissements.

| Cas | Image | Physique | Surfaces | Caustiques | Composition |
| --- | --- | --- | --- | --- | --- |
| 3 habitants, jour | 16,7 / 17,4 | 1,7 / 2,4 | 1,2 / 2,0 | 0,4 / 0,6 | 1,5 / 2,0 |
| 6 habitants, jour (plafond levé pour l'essai) | 16,7 / 17,6 | 2,9 / 3,8 | 1,4 / 2,6 | 0,4 / 0,6 | 1,8 / 2,3 |
| 6 habitants, nuit de fête (plafond levé) | 16,7 / 17,7 | 2,7 / 3,4 | 0,6 / 2,1 | 0,4 / 0,6 | 1,8 / 2,2 |

Ce que cela change au plan :
- Le constat de la section 1 (« trois habitants tiennent tout juste ») date d'avant le masque par brique. Sur le Mac de référence, six habitants restent calés sur 60 images/s ; le CPU tient sous 10 ms et la physique coûte environ 0,4 ms par gelée. Le goulot de la phase 1 est le téléphone, pas le Mac.
- La peau paramétrique des mascottes isolées existe déjà (`src/graphics/mascot-surface.ts`) : c'est elle qui rend la plupart des habitants. La surface SDF commune ne sert qu'aux gelées proches ou fusionnées.
- Il n'existe que six habitants et huit maisons. Dix habitants demandent du contenu avant la performance.

Lots, un commit chacun :

1. **Mesurer** : sonde `profile-village`, temps CPU par étape sur le canevas en mode `?diagnostics=1`, budget de population à un seul endroit (`residentBudget`) au lieu des « 2 ou 3 » répétés.
2. **Dix habitants** : quatre voisins de plus dans `packages/content` (huit types de personnalité), les maisons 3 et 4 habitées, deux nouveaux venus au camping en attendant l'île de la phase 2 ; les villages et sauvegardes existants reçoivent les nouveaux venus sans rien perdre.
3. **Dix dehors** : plafond porté à dix en Auto et Équilibrée, destinations de promenade plus nombreuses pour que la foule se répartisse, recettes de population mises à jour.
4. **Gelée légère** : les habitants loin du joueur et de la caméra passent sur une physique réduite (cage figée, ressort de squash), avec retour fluide à la gelée complète en approchant.
5. **Mesure de sortie** : `village-performance` à dix habitants et le joueur, mesures de téléphone (émulation, et protocole pour l'iPhone réel), plan mis à jour.

#### Avancement de la phase 1

| Lot | Commit | Résultat |
| --- | --- | --- |
| 1 — Mesurer | `117ae4e` | Sonde `scripts/profile-village.mjs`, temps CPU par étape sur le canevas (`data-cpu-stages`), `residentBudget` à un seul endroit |
| 2 — Dix habitants | `3b51efe` | Nougat, Pastille, Calisson et Chouquette : dix habitants, huit personnalités. Maisons 3 et 4 habitées, deux nouveaux venus logés à la mairie. Les anciens villages et sauvegardes les accueillent sans perte |
| 3 — Dix dehors | `dd9cbab`, `e7d83aa` | Budget de dix (quatre en Éco), promenades réparties entre place, bancs et portes de boutiques. Voir ci-dessous |
| 4 — Gelée légère au loin | `666a97a` | Peaux hors champ ni dessinées ni recalculées ; un habitant qui marche s'écarte au contact et ne bouscule plus l'enseigne |
| 5 — Mesure de sortie | `69ff4c4` | Compteur `?diagnostics=1` sur la page du jeu, protocole iPhone, recettes complètes |

**Ce que le lot 3 a trouvé.** Lever le plafond à dix faisait tomber l'image à 50 ms de médiane. Deux causes, aucune liée à la gelée elle-même :
- dès que deux boîtes englobantes se touchaient, les mascottes quittaient leur peau paramétrique pour la surface SDF commune, recalculée sur GPU (196 briques sales sur 241 à dix). Au village la fusion est coupée : l'union est dure et ce passage ne change rien à l'image. Une gelée garde maintenant sa peau tant que ni elle ni sa voisine ne peut se lisser (`src/sdf/mesher.ts`) ;
- la recherche d'escalade (`stepMascotControl`) cherchait l'empreinte SDF de la mascotte face à chacun des quelque 240 solides de la ville, à 240 Hz. Une borne déjà écrite pour les contacts (`maxBodyFootprint`) écarte les solides hors de portée : la physique de dix habitants passe d'environ 5 à 1,8 ms par image (banc Node, meilleur de trois).

Le budget suit désormais la qualité choisie et non la qualité Auto du moment : sous un pic de charge, Auto passait en Éco et des habitants disparaissaient en pleine promenade.

Mesures après le lot 3 (recette `village-performance`, Mac de référence partagé avec d'autres travaux GPU, charge moyenne 11 à 23) :

| Qualité | Jour, médiane / p95 | Nuit de fête, médiane / p95 | Dehors |
| --- | --- | --- | --- |
| Équilibrée | 16,7 / 17,4 | 16,7 / 17,4 | 10 |
| Éco | 16,7 / 17,3 | 16,7 / 17,4 | 4 |

La nuit Équilibrée, en échec avant la phase 1 avec trois habitants (p95 32 à 33 ms), passe avec dix. Toutes les recettes du village passent, sauf `village-residents` sous forte charge : sa fenêtre de trois minutes a vu la charge monter à 50, et la même recette mesure aussi des p95 de 33 à 66 ms à 23 h, avec aucun habitant dehors. C'est la machine partagée, pas la population.

**Ce que le lot 4 a changé par rapport au plan.** La « gelée légère » prévue (cage figée et ressort de squash au loin) n'a pas été écrite : après le lot 3, la cage ne pèse que 2 % de la physique (`stepCage`), et le gain aurait été invisible. Les coûts restants étaient ailleurs :
- les peaux des habitants hors champ étaient recalculées et dessinées à chaque image ; elles ne le sont plus (marge de 15 cm autour du champ pour les ombres et reflets proches du bord) ;
- les habitants bousculaient l'enseigne JELLY de plusieurs centimètres par minute, ce qui la déformait et recalculait sa surface SDF (70 briques par image). Un habitant qui marche s'écarte désormais : au contact d'un corps qui ne s'écarte pas (lettre, joueur), lui seul recule. Le joueur garde le droit de pousser l'enseigne.

#### Mesure de sortie

Page du jeu, dix habitants dehors et le joueur, qualité Équilibrée, Mac de référence partagé (charge moyenne 9 à 20), temps CPU par image en millisecondes :

| Cas | Image médiane / p95 | Physique | Peaux | Composition | Briques SDF recalculées |
| --- | --- | --- | --- | --- | --- |
| Départ, 3 habitants (studio) | 16,7 / 17,4 | 1,7 | 1,2 | 1,5 | 0 |
| 10 habitants, avant les lots 3 et 4 | 50,1 / 100,1 | 12,4 | 1,6 | 2,4 | 196 |
| 10 habitants, jeu, après le lot 4 | 16,7 / 18,2 | 2,0 | 1,9 | 2,0 | 0 |
| 10 habitants, jeu, format téléphone émulé | 16,7 / 18,4 | 1,9 | 2,4 | 2,1 | 0 |

Recettes : les 26 recettes (salon, ville, village) passent au premier essai, après mise à jour de `village-demo` pour dix habitants. La page du jeu n'ouvre plus l'aide de l'éditeur au premier lancement (fuite de la phase 0, masquée jusqu'ici par les recettes qui fermaient l'aide d'office).

**Critères de sortie.**
- Dix habitants dehors et le joueur sur le Mac de référence : tenu, l'image reste calée sur 60 images/s. Le p95 mesuré par intervalles de rafraîchissement est de 17,4 à 18,5 ms, pas ≤ 16,7 ms : à 60 Hz, le moindre retard d'un rafraîchissement compte double. Les recettes gardent leur seuil de 20 ms.
- ≤ 33 ms sur un iPhone réel : **non mesuré**, à faire par le propriétaire avec le protocole ci-dessous. Le format téléphone émulé tourne sur le GPU du Mac et ne qualifie aucun téléphone.
- Aucune différence de matière à moins de 1 m : la peau paramétrique était déjà celle des mascottes isolées ; avec la fusion coupée, l'union dure de la surface SDF dessinait les mêmes formes. Seul un contact franc entre deux gelées montre désormais deux surfaces au lieu d'une, sans lissage dans les deux cas.

**Protocole iPhone.** Compiler et servir `dist/` en HTTPS sur le réseau local comme dans [le banc mobile](../docs/verification/mobile-banc-2026-10-16.md) (certificat compris), puis ouvrir `https://<adresse du Mac>:5274/apps/game/?diagnostics=1`. Un compteur en haut à droite affiche médiane, p95, nombre d'habitants dehors et qualité effective, sur les 180 dernières images. Relever trois cas, téléphone posé, après une minute de jeu chacun : 10 h en marchant sur la place, 10 h immobile près de la fontaine, et la nuit de fête si elle tombe (sinon 21 h). Si le p95 dépasse 33 ms, choisir la qualité Éco (quatre habitants) dans les réglages de l'éditeur, section Studio, sur la même adresse sans `apps/game/` : il partage le village avec le jeu. Refaire alors la mesure, et noter modèle, iOS et chauffe.

### Phase 2, lots

Point de départ (26 octobre 2026) : la ville est un diorama Blender construit depuis `assets/town/layout.json` (`town.glb`, cartes de lumière jour et nuit cuites par Cycles), posé comme un plateau de 2,52 × 1,80 m. La physique en tire ses solides (`townSolids`), la navigation les sonde case par case, et l'ombre du soleil couvre le plateau seul.

Choix de départ : la ville cuite reste le quartier central de l'île. Elle est déjà construite depuis `layout.json`, et sa lumière cuite est la meilleure image du jeu aujourd'hui. Le reste de l'île est en tuiles, éclairé en temps réel, avec des couleurs accordées à la ville. Reconstruire la ville elle-même en tuiles éclairées en temps réel se décidera quand l'île tiendra la comparaison.

1. **Grille de l'île** (`packages/world/island.ts`, pur) : tuiles de 9 cm (la largeur d'une mascotte), niveaux d'altitude, sol (mer, sable, herbe, rivière, ville), tranches de 16 × 16. Île déterministe d'au moins quatre fois la ville, ville au centre, rivières prolongées jusqu'à la mer, plage tout autour, un plateau en falaise.
2. **Terrain** : maillage par tranche (dessus, falaises, plage, mer), éclairé en temps réel, autour de la ville ; solides physiques regroupés en rectangles ; mer nageable.
3. **Parcourir l'île** : navigation sur la grille, habitants et joueur sur toute l'île, ombre du soleil qui suit le joueur.
4. **Caméra de jeu et manette** : caméra inclinée qui suit le joueur, courbure du monde, Gamepad API.
5. **Meubles sur toute l'île** : pose sur n'importe quelle tuile de terre ferme, meubles dans la sauvegarde (module `world`) au lieu du brouillon, migration.
6. **Saisons** : palettes de l'île et de la ville par saison.
7. **Mesure de sortie** : budget de la phase 1 sur l'île, recettes.

#### Phase 2, lot par lot

| Lot | Commit | Résultat |
| --- | --- | --- |
| 1 — Grille de l'île | `9ca82cf` | `packages/world/island.ts` : tuiles de 9 cm, sol, niveaux, tranches de 16 × 16 ; 23 m² de terre, 5,1 fois la ville |
| 2 — Terrain | `77ae1a0` | Blocs de terre (rendu et solides), mer en rectangles sur les seules tuiles de mer, rivières de l'île avec le matériau de la ville ; chaque gelée ne consulte que les solides proches |
| 3 — Parcourir l'île | `0cba204` | Navigation sur toute l'île (A* sur indices, de 0 à 19 ms par chemin), habitants qui sortent de la ville, plage au niveau de la prairie, ombre qui suit la caméra |
| 4 — Caméra et manette | `9c1eed8` | Caméra de jeu inclinée vers le nord, zoom seul ; manette standard |
| 5 — Meubles | `d4016a2` | Pose sur toute terre ferme ; meubles dans le module `world` de la sauvegarde, migration depuis le brouillon |
| 6 — Saisons | `7661c9c` | Prairies, plages et arbres de la ville aux couleurs de la saison |
| 7 — Mesure de sortie | `57fbb47` | Parcours au doigt sur l'île, recettes complètes, mesures |

**Critères de sortie.**
- Île d'au moins quatre fois la ville : 23 m² de terre, 5,1 fois la ville (`verify-island`).
- Parcourue au clavier, au doigt et à la manette : recettes `island` (clavier jusqu'à la plage, puis joystick tactile sur téléphone émulé) et `gamepad` (manette simulée).
- Un meuble sur n'importe quelle terre ferme : `verify-village-placement` sur toute l'île, recette `island` (banc posé dans la prairie, retrouvé après rechargement).
- Quatre saisons visibles : recette `seasons`, quatre dates photographiées.
- Budget de la phase 1 tenu : `village-performance` sur l'île, dix habitants, p95 18,3 à 18,5 ms dans les six cas. La page du jeu mesure 1,0 ms de physique et 0,9 ms de peaux par image (contre 2,0 et 1,9 avant la phase 2, grâce aux solides rangés par case).
- Recettes : 30 sur 30 (salon, ville, village). `village-events` a échoué une fois sur la fête (p95 34 ms) sous charge, puis passé deux fois de suite.

**Écarts et limites.**
- La ville reste le diorama cuit, au centre de l'île ; elle n'est pas reconstruite en tuiles éclairées en temps réel. L'île est en lumière temps réel : le raccord se voit peu de jour, davantage la nuit.
- L'île n'était pas habillée à la sortie de la phase 2. C'est fait sur `claude/019-habillage` (27 octobre 2026) : 35 arbres en barbe à papa et 9 gommes, refaits aux mesures de la ville (`scripts/candy_kit.py`) et vêtus de ses matériaux, semés de façon déterministe sur les prairies et les plateaux (solides, contournés par la navigation, aux couleurs de la saison) ; des plages qui plongent dans la mer, aux coins arrondis, à la place de l'escalier des tuiles. Les fleurs et les rochers restent à faire.
- Pas de courbure du monde : elle demande de déformer les sommets de tous les matériaux, gelée transmissive comprise.
- Le terrain est un seul maillage ; la reconstruction par tranche (terraformation) n'est pas écrite.
- La plage est au niveau de la prairie : une mascotte ne monte aucune marche. Les plateaux se gravissent en grimpant (gelée collante) ; les habitants n'y vont pas.
- Les meubles s'alignent sur une grille de 9 cm décalée d'une demi-tuile par rapport aux centres des tuiles, pour garder les positions déjà posées en ville.

### Découpage de `src/runtime.ts`

Fait sur `claude/019-runtime` le 27 octobre 2026, sans changer le comportement, et fusionné dans `codex/grok-g10-a11y` (`196972e`). `runtime.ts` passe de 1 170 lignes (105 Ko) à 631 lignes (54 Ko). Il garde la composition de la scène, la boucle d'image, l'adaptateur de l'application et le câblage des entrées.

| Lot | Commit | Module | Contenu |
| --- | --- | --- | --- |
| 1 | `236fcb9` | `src/runtime/village-session.ts` | Sauvegarde du village, trouvailles, promenades de l'herbier et du givre, activités, boutiques, habitants, courrier, aménagement, population dehors et marche des habitants |
| 2 | `56a7622` | `src/runtime/editor-gestures.ts` | Sélection, prise, lancer, pose précise et rebond, chacun une transaction du document |
| 3 | `56a7622` | `src/runtime/frame-all.ts` | Cadrage « tout voir » |
| 4 | `56a7622` | `src/runtime/companion-cues.ts` | Mémoire des compagnons, accueil, lecture des mots et horloge des signaux |

**Vérification.** Types, 96 tests CPU et 29 recettes Chrome (salon, ville, village) verts après chaque étape, au premier passage.

**Ce qui reste.**
- Le Studio et le jeu partagent encore la même fonction `startGame` : les gestes de l'éditeur sont installés dans le jeu, où le mode Incarner les neutralise.
- Les commandes du Studio (enregistrement, lecture, export, comparaison) et l'adaptateur restent dans `runtime.ts`, liés à l'état de la boucle (pause, horloge, opération en cours).
- La simulation suit toujours l'image ; la boucle à 30 Hz n'est pas écrite.

### Phase 3, lots

Point de départ (28 octobre 2026) :
- La pêche tire l'une de quatre prises, sans saison ni lieu.
- Les lucioles sortent la nuit, et la pelle déterre un trésor par jour.
- On secoue les arbres de la ville.
- La Bonbonthèque note le premier jour où chaque objet a été trouvé (`collection`), sans rien exposer.

Choix de départ : les créatures vivent dans leur propre fichier de contenu, à côté des objets. La table dit quand et où chaque espèce paraît. Le monde dit seulement quel lieu se trouve sous une tuile.

1. **Tables de créatures** (`packages/content/critters.json`, `packages/sim/critters.ts`, pur) : poissons de sirop, insectes de sucre, fossiles de nougat et coquillages. Pour chacun : mois, heures, lieu, rareté, taille d'ombre et prix. Le tirage est déterministe. Une année simulée par un joueur scripté prouve qu'aucune espèce n'est introuvable.
2. **Lieux de l'île** (`packages/world/habitats.ts`) : chaque tuile donne son lieu (mer, rivière, embouchure, plage, prairie, plateau, ville), et chaque arbre le sien.
3. **Pêche** : des ombres de taille visible dans l'eau, et la prise tirée dans la table du lieu et de l'heure. Les quatre prises actuelles deviennent des rebuts rares.
4. **Insectes** : posés ou en vol selon le lieu et l'heure, attrapés au filet. Les lucioles deviennent une espèce de la table.
5. **Fossiles et coquillages** : des fossiles enterrés chaque jour sous des marques au sol, expertisés au musée, et des coquillages sur la plage.
6. **Bonbonthèque-musée** : dons, une salle par famille, un conservateur, et un module `museum` dans la sauvegarde.
7. **Arbres et rochers** : les arbres de l'île donnent des fruits, et des rochers se frappent à la pelle.
8. **Jardin** : planter, faire pousser et croiser les fleurs (N08), avec un rattrapage des jours d'absence.
9. **Usure des outils.**
10. **Mesure de sortie** : une année simulée sans rendu remplit le musée, et les recettes passent.

#### Phase 3, lot par lot

| Lot | Commit | Résultat |
| --- | --- | --- |
| 1 — Tables de créatures | `cccd7db` | 34 poissons, 35 insectes, 22 fossiles et 8 coquillages dans `critters.json`. `sim/critters.ts` fait le tirage pondéré par la rareté selon le mois, l'heure et le lieu, et enterre quatre fossiles distincts par jour. `verify-critters` : la mer, la rivière et l'embouchure ont une prise à toute heure de tous les mois. En jouant chaque jour, un joueur scripté complète les fossiles en mars, les coquillages en juin, et les poissons et insectes début septembre. |
| 2 — Lieux de l'île | `3eab14a` | `world/habitats.ts` donne le lieu de chaque tuile : mer, rivière (celle de la ville comprise), embouchure, plage, prairie, plateau, ville. Deux embouchures de 36 tuiles, une à chaque bout de la rivière. Chaque arbre garde son lieu : les 11 de la ville dans l'ordre de `shakeTree`, puis les 35 de l'île, tous sur l'herbe. `CRITTER_PLACES` relie ces lieux à ceux des tables : les insectes « eau » volent au-dessus de la rivière et de l'embouchure, et les fossiles sont sous l'herbe. `verify-habitats` : chaque lieu nommé par une espèce s'atteint à pied, et la mer, la rivière et l'embouchure se pêchent depuis la rive. |
| 3 — Pêche | `4be9fed` | `world/shadows.ts` place chaque heure des ombres de poissons (22 en moyenne) sur l'eau libre qu'une ligne atteint depuis la berge : au-delà du plateau de sable des plages, entre les berges des rivières de l'île, hors des ponts de la ville. Chaque ombre porte sa prise, tirée dans la table du lieu, du mois et de l'heure, et la taille d'ombre de l'espèce ; une ombre sur douze cache un rebut (les quatre anciennes prises, la botte plus rare). On vise l'ombre devant soi, jusqu'à 30 cm ; l'ombre ferrée rejoint le bouchon. Une prise retire l'ombre pour la journée, un raté la laisse. Les poissons se nomment, se vendent au prix de la table et se relâchent. `verify-fishing` : nage toujours dans l'eau libre, rive atteignable depuis la terre ferme, prises conformes à la table, 8,3 % de rebuts, les 34 poissons croisés en un an. Recette `village-activities` mise à jour. Revue par Codex : deux défauts corrigés avant le commit (la bande de terre au bord des rivières de l'île passait pour de l'eau ; le test anti-doublon ne ferrait pas dans la fenêtre). Limites : la Bonbonthèque ne compte que les objets (les poissons attendent le musée, lot 6) ; une ombre ferrée au changement d'heure disparaît sous le bouchon. |
| 4 — Insectes | `8afa95f` | `world/bugs.ts` sort chaque heure les insectes de chaque lieu, tirés dans la table : 20 en moyenne un midi de juillet. On les trouve sur les prairies, les plateaux et la plage, sur les troncs, au bout des bancs et sous les lampadaires de la ville, et au-dessus de l'eau près d'une berge. Une espèce est posée ou en vol (champ `pose` de `critters.json` : dix volent hors de l'eau). Le filet attrape l'insecte le plus proche à 10 cm, avant de secouer l'arbre ; un insecte pris disparaît pour la journée, et des poches pleines le laissent en place. Les insectes sont dessinés en deux instanciations, corps et ailes, à la couleur de leur parfum. La luciole n'est plus un objet : c'est la luciole de sucre de la table, de mai à septembre la nuit au-dessus de l'eau. Une ancienne sauvegarde la retrouve sous son nouveau nom, en gardant le premier jour de sa découverte, et Dragée et Nougat aiment désormais la luciole de sucre. Les essaims de la ville restent un décor. `verify-bugs` : emplacements atteignables depuis la terre ferme, insectes conformes à la table, les 35 espèces sorties en un an, migration. Recette `village-activities` : une fourmi de sucre attrapée près d’un banc ; 31 recettes vertes. Limite : comme les poissons, les insectes attendent le musée (lot 6) pour paraître dans la Bonbonthèque. |
| 5 — Fossiles et coquillages | `d64a6ab` | `world/finds.ts` enterre chaque jour les quatre fossiles du jour (`buriedFossils`) sous des fissures, sur l'herbe des prairies et des plateaux, à l'écart des arbres et à 45 cm l'une de l'autre. Il pose aussi six coquillages du mois sur le sable sec de la plage. Avec une pelle en poche, les fissures se dessinent sur l'herbe, trois éclats sombres chacune. La pelle déterre le fossile à 8 cm, une fois par fissure ; avec des poches pleines, il reste enterré. Les coquillages se ramassent comme les autres trouvailles. Posés à terre, coquillages et fossiles restent au sol, alors que poissons et insectes sont relâchés. `verify-finds` vérifie les fissures et les coquillages d'un jour, puis une année : les 22 fossiles et les 8 coquillages paraissent, chacun en sa saison. La recette `village-activities` déterre un fossile dans la prairie et ramasse un coquillage. `game`, `village-items` et `village-keyboard` comptent désormais les coquillages parmi les trouvailles au sol ; les 21 recettes du village sont vertes. Écart : les fossiles sortent déjà identifiés ; leur expertise passe au lot 6, avec le conservateur du musée. |
| 6 — Bonbonthèque-musée | `450bd7b` | Pistache tient la Bonbonthèque-musée à la porte de la tour de l'horloge (`museum.json` : nom, répliques, une salle par famille). Les fossiles déterrés arrivent « à expertiser » (`unassessed:<espèce>`) : sans nom, sans prix et hors de la Bonbonthèque jusqu'à l'expertise, qui les nomme tous d'un coup et les note du jour. On donne une pièce par espèce de poisson, d'insecte ou de fossile ; les coquillages et les objets restent hors des salles. Pistache remercie selon la salle et annonce une salle complète. La Bonbonthèque a cinq onglets (objets, aquarium de sirop, serre de sucre, galerie des nougats, coquillages) avec la date de découverte et celle du don. La sauvegarde gagne un module `museum` (version 1) : une ancienne sauvegarde ouvre un musée vide, un musée plus récent est protégé. Le comptoir le plus proche l'emporte désormais, car la tour et la pâtisserie sont voisines. `verify-museum` : expertise, dons, salle complète, sauvegarde. Nouvelle recette `village-museum` ; `village-activities` vérifie le fossile à expertiser. Limite : les salles sont des pages du panneau ; l'intérieur en bocaux de gelée attend le gestionnaire de lieux (phase 4). |
| 7 — Arbres et rochers | `8913ad6` | `world/harvest.ts` donne aux 35 arbres de l'île hors de la ville trois fruits de leur saveur, accrochés sur le feuillage : cerises confites sur les arbres rouges, pêches de guimauve sur les roses. Les arbres de la ville gardent leur barbe à papa. On secoue un arbre à 12 cm du tronc ; ses trois fruits tombent autour du tronc, à la hauteur de son sol, plateau compris, et se ramassent jusqu'au soir. Ils repoussent trois jours plus tard ; reculer l'horloge ne les fait pas repousser. La sauvegarde gagne un module `orchard` (le jour de la dernière secousse de chaque arbre, oublié une fois l'arbre reverdi). Les 9 bonbons-gommes de l'île sont ses rochers : avec la pelle, trois frappes par jour, chacune un éclat de gomme, un cristal de sucre ou parfois un berlingot ; le rocher doré du jour donne 20, 40 puis 60 pépites. Trois objets en plus (cerise confite, pêche de guimauve, éclat de gomme). Plus rien ne se secoue, se frappe, se déterre ni se ramasse depuis le bas d'une falaise : la hauteur doit être à moins de 5 cm. `verify-orchard` : fruits sur le feuillage et au pied de l'arbre, repousse, rochers, rocher doré, poches pleines, sauvegarde. Nouvelle recette `village-orchard` sur un arbre de plateau ; `moveVillagePlayer` accepte une hauteur de dépôt. Au passage complet, 15 des 23 recettes du village sont vertes, dont `village-orchard`, `village-museum` et `village-activities` ; `gamepad` et `village-performance` le sont relancées seules. Six autres (`village-tabs`, `village-frost`, `village-furnishing`, `village-herbarium`, `village-events`, `village-residents`) échouent aussi sans le lot 7. Le 1er novembre, relancées seules, elles échouent toujours : le GPU est occupé à 100 % par d'autres travaux en cours sur la machine (tests Playwright de ChatGPT_Holocloth, build Xcode). Seule, l'app est prête en 3,4 s. Elles sont à repasser une fois le GPU libre. Limite : le feuillage de l'île ne tremble pas quand on secoue, le rocher ne bouge pas quand on le frappe. |
| 8 — Jardin | `469240c` | Le jardin de confiseur (N08). `flowers.json` décrit trois plantes (menthe en sucre, fraise gélifiée, fleur de sucre), sept couleurs et quatre croisements ; une plante est un objet des poches, `plant:<espèce>:<couleur>`. On la plante depuis les poches sur l'une des 1 818 tuiles d'herbe libres de l'île (`world/garden.ts`), une par tuile ; elle fleurit deux jours plus tard. L'arrosoir, que tout le monde sait fabriquer, arrose une plante une fois par jour ; la pelle la remet en poche. Chaque nuit, une plante en fleur arrosée ou mouillée par la pluie peut donner un enfant avec une voisine en fleur de la même plante, 60 fois sur 100, sur une tuile libre à côté ; sa couleur suit la table (rouge et jaune donnent orange, rouge et blanche rose, deux blanches parfois bleue, rose et bleue violette). Les jours d'absence sont rattrapés nuit par nuit, à l'identique de jours joués, jusqu'à 90 jours ; le jardin s'arrête à 300 plantes. La boulangerie vend chaque jour trois plants de couleur de base à 30 pépites. Les plantes se vendent au comptoir, de 10 à 300 pépites selon la couleur. La sauvegarde gagne un module `garden`. `verify-garden` : règles, croisements, rattrapage, île, boutique, sauvegarde, et une année où un jardinier scripté obtient les 21 plantes en 35 jours. Nouvelle recette `village-garden` : un enfant né pendant la nuit, arroser, déterrer, planter, acheter. Écarts : sans outil en main, l'arrosoir passe avant la pelle ; les fleurs n'ont pas de salle dans la Bonbonthèque ; aucun insecte ne vient encore sur les fleurs ; un meuble peut être posé sur une plante. Recettes du village complètes non rejouées, GPU occupé (voir plan 020, lot A4). |
| 9 — Usure des outils | `c53a77b` | `items.json` donne une durée de vie à la canne (30 usages), au filet (30), à la pelle (100) et à l'arrosoir (100). `sim/tools.ts` compte un usage quand l'outil rapporte quelque chose : une prise ferrée, un insecte attrapé, un fossile ou le trésor déterré, une frappe sur un rocher, une plante déterrée, un arrosage. Un raté ou des poches pleines ne comptent pas. Au dernier usage, l'outil fait son travail puis quitte les poches ; un deuxième outil du même genre repart à neuf, et l'atelier de la halle en refabrique. Le village annonce les cinq derniers usages, le dernier, puis la casse. La sauvegarde gagne un module `tools`. `verify-tools` : chaque usage, la casse, un mois d'usage régulier, la sauvegarde. Nouvelle recette `village-tools` : un arrosoir et une pelle cassent à leur dernier usage, l'arrosoir est refait à l'atelier. Écart : l'usure n'est visible que par les annonces, la jauge dans les poches attend l'interface en grille (plan 020, C2). |
| 10 — Mesure de sortie | `da1f316` | `verify-phase3-year` joue une année sans rendu, sur l'île réelle et avec les règles du jeu. Chaque matin le joueur ramasse les trouvailles, refait à l'atelier les outils cassés, frappe les rochers, déterre le trésor et les fossiles ; puis il sort trois heures, cinq lancers et cinq coups de filet par heure, en ne voyant d'un poisson que le lieu et la taille de son ombre. Il fait expertiser, donne au musée et vend le reste. **Le musée est complet le 2 septembre** : fossiles le 24 février, insectes le 1er septembre, poissons le 2 septembre ; aucune espèce introuvable. 182 cannes, 182 filets et 104 pelles cassés et refaits ; jamais plus d'un jour sans outil. Chiffres dans `docs/verification/020/phase3-annee.json`. Recettes : au passage complet du 10 novembre, GPU libre au départ, 21 des 25 recettes du village sont vertes, dont les quatre qui ne chargeaient pas le 1er novembre et `village-performance`. Rouges : `village-events` et `village-residents` sur leur budget de cadence (33 ms de p95, sorti de ces recettes par le lot A1 du plan 020) ; `gamepad` et `village-keyboard`, vertes relancées seules (deux et quatre fois), fragiles quand elles s'enchaînent derrière une autre. Constat hors critère : ce joueur gagne 1,12 million de pépites dans l'année, environ 3 000 par jour, pour un objet le plus cher à 950. |

### Audit du 28 octobre 2026

Un audit de la branche `claude/019-collecte` (commit `c6d0976`) a rejoué `npm run check` et six recettes : tout était vert. Il a aussi trouvé trois façons de perdre de la progression, qu'aucun test ne couvrait. Chacune est corrigée dans son propre commit, avec un test qui échoue sur le code d'avant.

| Défaut | Commit | Correction et preuve |
| --- | --- | --- |
| B3 — Une lecture en échec suivie d'un écrasement | `b7389ff` | Après une lecture en échec, le store relit avant d'écrire : un stockage vide reçoit le village, une sauvegarde trouvée est gardée pour le prochain lancement. La bannière affiche « Non sauvegardé ». Quatre cas dans `verify-village-store` |
| B2 — Un onglet en retard écrase un autre | `4b542a6` | Un store n'écrit que ses propres changements, et seulement par-dessus la sauvegarde qu'il a vue ; IndexedDB vérifie et écrit dans une même transaction. L'onglet en retard cesse d'enregistrer et affiche « Modifié dans un autre onglet ». Huit cas dans `verify-village-store` et une recette `village-tabs` à deux pages d'un même contexte Chrome |
| B1 — L'import d'une sauvegarde efface ses meubles | `3304842` | L'import remplace le village et le mobilier de la scène en une opération : `loadScene` avec `freshHistory`, qui empêche l'annulation de revenir avant l'import, et pas de réécriture du module `world` par la scène précédente. Succès annoncé après l'écriture. Test dans `verify-app` et recette `village-import`, avec le vrai sélecteur de fichier, dans un village vide puis meublé |

**Vérification.** `npm run check` vert (106 tests CPU, types, build, `verify-dist`) ; recettes `village-import`, `village-tabs`, `game`, `island`, `gamepad`, `village-keyboard`, `village-economy` et `village-furnishing` vertes. Lors d'un passage, `village-furnishing` a échoué sur la hauteur d'un saut, sur une machine chargée (p95 34,5 ms), puis est passée seule.

**Limites.**
- Une sauvegarde corrompue (illisible au décodage) est toujours remplacée par un nouveau village au lancement, comme avant ; ses octets ne sont pas mis de côté.
- Dans l'onglet en retard, les changements faits depuis le conflit ne sont pas enregistrés : ils sont signalés, pas fusionnés.
- Un rechargement moins de 200 ms après une action pourrait, en théorie, afficher un faux conflit. Rien n'est perdu ; il faut recharger. Non observé.
- Comme tout `loadScene`, l'import replace les habitants et le joueur aux positions du document.

**Dette relevée par l'audit, non traitée ici.** Le jeu et le Studio appellent toujours `startGame` ; la boucle à 30 Hz n'est pas écrite ; les recettes chargent `playwright-core` depuis `~/.grok/tools`, hors des dépendances du projet ; Vite signale des morceaux de plus de 500 Ko (`runtime`, `three`) et un import dynamique inefficace de `library-store.ts`. La phase 3 a repris au lot 2, les lieux de l'île (`3eab14a`).
