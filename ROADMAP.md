# Roadmap — Jelly World (Jelly Text)

*Mise à jour : 28 novembre 2026.*

**Feuille de route de référence : [022 — De la bêta 0.1 à la version 1.0](plans/022-roadmap-jelly-world.md).**

Le projet a dépassé son point de départ d’éditeur de lettres en gelée : **Jelly World** est désormais un jeu de village et d’île en gelée (dans l’esprit d’*Animal Crossing*, signé par la matière gelée, les lettres et la confiserie) ouvert à `/`, tandis que le **Studio Jelly Text** reste accessible à `/apps/studio/`.

---

## État réel au 28 novembre 2026

- **Fait et qualifié localement sur `beta/0.1` (`b8a25a3`)** : jeu séparé du Studio, simulation à pas fixe, sauvegarde modulaire IndexedDB, récupération WebGPU (10/10 à froid, 10/10 à deux onglets), caméra plongeante avec démasquage, courbure du monde, île saisonnière et chemins, ombres de contact, ciel/météo, 157 icônes, poches en grille, outil en main et roue, bulles de dialogue, 10 voix babillées, cartes de prise, Sucrophone, 99 créatures en données, jardin, usure des outils, Herbier de praliné, Promenade du givre, écran d’arrivée **D1** et premier jour guidé **D2** (128 tests CPU, 203 assets, **18,2–18,4 ms p95** sur `/`).
- **Blocage avant ouverture publique de `beta/0.1`** : perte d’un objet posé puis reposé après rechargement. Le correctif de collision d’identifiant (`opus/021-objets-poses`, `58c4712`) et les recettes build HTTPS (`opus/021-recettes-build`, `ede37cb`) sont livrés localement mais non relus ni fusionnés ; la persistance des objets laissés au sol (`loosePickups`) reste à ajouter.
- **Autres lots livrés en attente de relecture/fusion** : règle pure des Gommettes (`opus/020-d3`, `c9e759d`), Note de l’île (`codex/020-d5`, `fe74df7`), 800 répliques d’habitants (`codex/020-f1`, `cb6b04d`).
- **Non encore vérifié avec des humains** : test des 10 minutes (3 nouveaux joueurs), écoute réelle des 10 voix, lecteur d’écran réel, manette physique, iPhone/mobile réel, déploiement HTTPS public.

---

## Les cinq jalons de la suite

| Jalon | Cible joueur | Priorités clés | Porte de sortie |
| --- | --- | --- | --- |
| **0 · Bêta 0.1** | *Le Premier Jour* (sortie web publique) | Fusionner `021-objets-poses`, sauvegarder les objets au sol, contre-relecture B4/B5, écoute voix C5, 3 essais humains, écran sans WebGPU, déploiement HTTPS + rollback, branche unique + CI sans GPU | 0 perte de données, `--set village` 100 % vert sur build HTTPS, ≥ 2/3 joueurs finissent le Jour 1 en ≤ 10 min, p95 ≤ 20 ms |
| **1 · Bêta 0.2** | *Revenir demain* (Jour 2 à 7 + ressenti) | Fusionner F1 (800 répliques) et D5 (Note de l’île), écran Gommettes (D3) + équilibre économique, **H2 Sons du monde** (avancé ici), déblocages D4 (musée, boutique, pont/rampe), **Mon adresse dehors** (N06 + plaque gelée) & appli Photo, découper `village-session.ts` | Test du Jour 2 : chaque joueur trouve une nouveauté en < 1 min ; p95 ≤ 20 ms maintenu |
| **2 · Bêta 0.3** | *Chez soi & Le Musée vivant* | **E1** Gestionnaire de lieux/portes, **E2–E3** Maison en boîte à biscuits + rangement + 3 agrandissements, **E4** Salles du musée en bocaux de gelée, **E5** 10 intérieurs d’habitants, **H1** Musique horaire synthétisée, catalogue étoffé à **80+ objets/variantes** + commande | 100 entrées/sorties sans fuite GPU, sauvegarde/export/import complet de la maison, cadence tenue dedans et dehors |
| **3 · 0.9 RC** | *Une île vivante, unique et à soi* | **F2–F5** Souvenirs, cadeaux signés, 6 mini-histoires, conversations entre voisins, visiteurs de la semaine (marchand, fèves de cacao, concours de pêche), anniversaires ; **Signature Jelly** (G01 mots en gelée offerts, G02 sonnette gouttes, G05 cachets) ; saisons **Fraise & Citron** + fête préparée (N16) ; **G1–G4** chemins, ponts/rampes, arbres plantés, terraformation par chunks | Année simulée complète 100 % faisable ; migration sans perte depuis `beta/0.1` |
| **4 · 1.0 & Suite** | *Partager, emporter, durer* | **Cartes postales visitables** sans serveur (N20), PWA hors-ligne, qualification **mobile WebGPU réel** (≤ 33,3 ms p95) et **manette physique**, visites synchrones à deux (conditionnel), passerelle Studio ↔ Jelly World, option desktop Tauri/Electron | Visite par lien en lecture seule sans toucher à la sauvegarde locale ; recettes vertes sur appareils réels |

Le détail des lots, les améliorations d’ordonnancement, les règles permanentes de qualité et les décisions ouvertes figurent dans [plans/022-roadmap-jelly-world.md](plans/022-roadmap-jelly-world.md).

---

## Repères dans les plans précédents

- **[021 — Bêta publiable](plans/021-beta-publiable.md)** : critères P0 de qualification HTTPS, sauvegardes et retour arrière.
- **[020 — Plan d’exécution Opus & Codex](plans/020-meilleur-jeu-opus-codex.md)** : découpage détaillé A–I, règles d’exécution et journal vérifié des vagues 1–4.
- **[019 — Architecture Bonbon Crossing](plans/019-bonbon-crossing-architecture.md)** : séparation en paquets, simulation pure, gelée à niveaux de détail, décision de rester sur Three.js WebGPU.
- **[018 — Gestes et rituels](plans/018-gestes-et-rituels-bonbon.md)** et **[017 — Habiter le village bonbon](plans/017-vivre-au-village-bonbon.md)** : quatre saisons de confiserie, six histoires de voisins et six gestes propres à la gelée.
- **[001 à 016](plans/README.md)** : historique fondateur du Studio Jelly Text, de la mascotte inspirée de Softie (lots 0–5, G11–G18), de la machine à vagues et du premier village.
