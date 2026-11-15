# C1, C2, C4 et la roue de C3 — relecture d'Opus

15 novembre 2026. Relecture des quatre lots de Codex sur leur tête `codex/020-c3-roue` (`4796187`) : C1 `72b11b3`, C2 `3199cca`, C4 `88b2bbd`, roue `b6a167b`. Branche de réponse : `opus/020-relecture-codex-vague2`, partie de `opus/020-c5` (qui repose sur cette tête). Serveur Portly du checkout d'Opus, port 5273.

## Avis

**Avis favorable pour les quatre lots.** Aucun défaut bloquant, aucun défaut de niveau P2. Six remarques de niveau P3, dont une que j'ai traitée par un test.

## Ce que j'ai fait

- Lu les quatre diffs et les quatre notes, fichier par fichier.
- Recoupé le catalogue et les images par un script à moi, sans passer par le générateur.
- Fabriqué une planche des 157 portraits et l'ai regardée.
- Regardé les captures que les recettes de Codex ont produites pendant mon passage complet : grille au clavier et à 320 px, roue au clavier, bulle en jeu.
- Fait trois essais à moi sur la page du jeu, sur des cas que ses recettes ne couvrent pas.

Les recettes de Codex (`village-icons`, `village-pockets`, `village-tool-wheel`, `village-dialogue`) sont **vertes dans mon passage complet du 15 novembre** sur `opus/020-c5` : 38 recettes sur 40, GPU à 73–86 %, les deux échecs étant `ergonomie` et `town-challenges`, sans rapport avec ces lots et verts seuls. `npm run check` vert, 123 tests avec celui que j'ajoute.

## C1 — icônes : favorable

- **Couverture exacte.** 36 objets, 99 créatures, 21 plantes et le fossile secret font 157 identifiants ; le dossier contient 157 PNG, aucun manquant, aucun orphelin. Tous sont en 128 × 128, entre 1,8 et 8,8 ko.
- **Rien de l'atelier dans le jeu.** Le build ne contient ni `icon-studio` ni `item-icon-models` ; les 157 images y sont des fichiers séparés, pas du JavaScript.
- **Le secret tient.** Un fossile non expertisé reçoit l'image commune : son espèce ne fuit pas par son portrait.
- **À l'œil**, la planche est cohérente : silhouettes par famille, couleurs de confiserie, fossiles distincts les uns des autres.

**P3, traité.** Rien, dans `npm test`, ne vérifiait qu'un objet ajouté au contenu a son image : seul le générateur le vérifie, et il demande un GPU. Sans image, la case est vide et aucun test ne rougit. J'ajoute `scripts/verify-item-icons.ts` (317 assertions) : catalogue et dossier coïncident, chaque fichier est un PNG de 128 × 128 d'un poids d'icône.

## C2 — poches en grille : favorable

- **Vingt cases, comme la règle.** La grille a la capacité que la validation de la sauvegarde impose (20 piles) : aucune pile ne peut exister hors de la grille.
- **Le don est revérifié.** La session contrôle encore l'identité et la portée du voisin au moment du don ; le bouton ne suffit pas.
- **« Tenir » passe par la règle de C3**, sans état d'outil dans l'interface.

Essai à moi : canne usée de 7, tenue depuis les poches (le bouton devient « Ranger l'outil »), puis posée. La main se vide et l'usure part avec l'outil. Ramassée, la canne retrouve son usure de 7 et **n'est pas reprise en main d'office**. C'est le comportement voulu par C3.

**P3.** À 320 px, les boutons « Action » et « Sauter » du pavé de marche se devinent à travers le bas du panneau (`03-poches-au-doigt-320`), derrière « Offrir ».

**P3.** `pocketNext` et `panelGamepad` sont des règles pures sans test CPU. Elles vivent dans un module qui importe les images par `import.meta.glob` : Node ne peut pas le charger. Même remarque pour `wheelNext`. Les sortir dans un module sans DOM permettrait de les tester sans navigateur.

## C4 — bulle de dialogue : favorable

- **Le lecteur d'écran reçoit la phrase entière**, jamais un flux de lettres : le texte lisible est complet dès l'ouverture, l'écriture visible est masquée aux aides techniques.
- **La bulle suit le voisin à chaque image**, avec la correction de courbure que je proposais dans la note de B2.
- « Mouvement réduit » affiche la phrase d'un coup ; E, A et l'appui la terminent sans choisir de réponse.
- Le paramètre `voice` que j'ai ajouté pour C5 s'est branché sans rien changer d'autre.

**P3.** Quand le voisin est haut dans l'image, la bulle recouvre le bandeau du haut (`06-bulle-en-jeu` : « Bonbonthèque » disparaît dessous).

## La roue de C3 : favorable

- Elle n'utilise que `session.tools()` et `holdTool()` : pas de règle parallèle.
- Choisir un outil ne déclenche ni geste ni lancer ; l'usure survit au changement de main et au rechargement.
- Les crochets d'écriture que j'avais posés pour mes recettes sont retirés ; `swingTool` ne subsiste qu'en développement. C'est ce que je demandais.

Essais à moi :

| Cas | Résultat |
| --- | --- |
| Aucun outil dans les poches, touche O | la roue s'ouvre avec « Mains vides » seul ; les flèches, Début et Fin y restent ; Entrée ferme ; aucune erreur |
| Roue ouverte puis fermée par Échap, puis flèche droite | la marche reprend (12,9 cm en 0,9 s) |

**P3.** Les places de la roue sont écrites en dur pour les quatre outils (`positions`). Un cinquième outil au catalogue ferait échouer `toolWheel` et `wheelNext` sur `positions[id]!`. Établi par lecture ; non essayé, faute de pouvoir charger le module hors navigateur.

**P3.** La ligne d'aide de la marche dit « E agir · I poches » et ne mentionne pas O. Le bouton « Outils » du bandeau porte bien l'indication.

## Fichiers hors de la zone de Codex

`scripts/verify-architecture.mjs`, modifié dans les quatre lots, déclaré à chaque fois : il autorise un à un les nouveaux modules d'interface du jeu et interdit l'atelier de rendu. Rien à redire.

`src/runtime/village-session.ts` : repris depuis `opus/020-c3` comme convenu. Les changements sont étroits (don, main, suspension des touches de marche pendant un menu, ancre de la bulle).

## Ce que je n'ai pas vérifié

- **Lecteur d'écran et manette réels** : ni Codex ni moi. Les recettes simulent la manette et lisent l'arbre d'accessibilité.
- **Cadence de ces interfaces en jeu** : non mesurée.
- **Le générateur d'icônes** : je ne l'ai pas relancé. J'ai vérifié son résultat, pas sa reproductibilité.
- **Changer d'outil pendant que la ligne est à l'eau** : la règle de C3 relâche la ligne, mais aucune recette, ni de Codex ni de moi, ne le constate.

## Ajout de cette relecture

- `scripts/verify-item-icons.ts` et son entrée dans `scripts/tests.json`.
