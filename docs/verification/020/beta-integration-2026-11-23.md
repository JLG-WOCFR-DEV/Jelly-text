# Intégration et démarrage de la bêta

23 novembre 2026. Candidat local `beta/0.1`, issu de `claude/019-collecte` (`f47f1b5`).

## Intégration

`02ad322` réunit B3–B5 et leurs suites, le Sucrophone, les cartes de prise, les gardes caméra et roue, et la correction de navigation de la recette `village-tabs`. La pile C7 contenait déjà le correctif de C6 qui conserve la carte au changement d’onglet et vérifie le portrait de l’espèce. La fusion C6 a rapproché les deux historiques. Les conflits de recettes ont conservé les vérifications des deux branches et l’accès aux panneaux par le Sucrophone. La contre-relecture de B4/B5 reste ouverte.

Installation `npm ci` dans le worktree neuf. Node 26.12.1, Python avec Pillow 11.3.0 et Chrome 157.0.8103.79. `npm run check` passe sur le candidat intégré et de nouveau après la protection du démarrage (`c340c19`), avec 127/127 tests, typage, build et 198 assets vérifiés.

Sur ce build, les quatre recettes multipages passent au premier essai. `village-tabs` vérifie notamment la sauvegarde à deux onglets et la reprise après rechargement. Givre, mobilier et herbier passent également.

## Démarrage WebGPU

Sur le build HTTPS local, la [recette de démarrage](../../../scripts/review-game-startup.mjs) force la première demande d’adaptateur à rester en attente. Avant le correctif, le statut « Initialisation WebGPU… » reste affiché au-delà des 35 s de la sonde. Après, le village affiche l’étape en erreur à 30 002 ms. Le bouton recharge la page et ouvre le village avec un seul canevas. GPU à 99 % au lancement de ces deux essais. La cause des incidents spontanés d’A2 reste ouverte.

Une tentative expirée garde son diagnostic dans le statut de la page. Si une opération finit après l’expiration, le signal abandonne l’initialisation avant de rendre le village actif. La relance après expiration part d’un nouveau document pour libérer le contexte de l’ancienne page.

Sur cinq contextes avec deux onglets chacun, les **10/10 ouvertures HTTPS** ont atteint le jeu, entre 1,53 s et 14,01 s après le début de la navigation. GPU relevé de 77 à 100 % au départ des visites. Aucune erreur JavaScript ni erreur de rendu WebGPU repérée par la recette. Ce passage mesure les ouvertures sous charge partagée.

Les rapports détaillés de la session sont sous `artifacts/beta/`. Les recettes ont utilisé Portly et des profils navigateur jetables.

## Arrivée Jelly World et routes publiques

Jelly World s’ouvre à `/`, le Studio Jelly Text à `/apps/studio/`. `/apps/game/` redirige vers la racine avec ses paramètres. Un lien de composition historique `/#scene=…` conserve ses paramètres et son fragment vers le Studio. L’arrivée est réservée aux nouveaux villages. Le profil est enregistré dans le module IndexedDB `arrival` et fait partie de l’export du village. L’île préremplie « Île Praline » reste modifiable. Les lettres en gelée du nom d’île utilisent l’arc d’accueil autour de la fontaine.

Sur Chrome et le build HTTPS local, la recette `review-game-arrival` a validé la navigation au clavier, la validation d’un champ vide, l’absence de débordement horizontal à 320 px, la personnalisation et sa reprise après rechargement, la migration d’une ancienne sauvegarde de 321 pépites et l’ouverture d’un vrai lien de composition au Studio. Les deux captures ont été inspectées. Les noms, la forme, le parfum et le nappage sont vérifiés aussi par les tests de sauvegarde et de scène.

Sur la route finale `/`, les **10/10 ouvertures à froid** ont abouti, en 1,20 à 2,35 s, avec des relevés GPU entre 0 et 9 % juste avant chaque navigation. Le premier essai de la série s’est interrompu sur un relevé à 48 % après une ouverture. La recette attend désormais une nouvelle fenêtre sous le seuil entre deux contextes. La sonde du blocage forcé passe de nouveau sur `/`, message à 30 001 ms puis relance réussie. Les preuves sont dans `artifacts/beta/startup-root-cold-2/` et `artifacts/beta/startup-root-recovery/`.

Sur le build final de cette passe (`930ab12`), `npm run check` passe avec **127/127 tests** et **203 assets** vérifiés. Les quatre recettes multipages passent à nouveau via `/apps/studio/` sur la prévisualisation compilée. Le dossier `artifacts/beta/village-pages-root/` contient les rapports.

La recette `review-game` passe au clavier, puis avec arrivée par tap à 390 px en simulation tactile. Sa première exécution attendait le canevas derrière le nouvel écran d’arrivée. La recette corrigée saisit un nom et valide par un tap, puis conserve ses vérifications de jeu et de séparation du Studio. Aucun changement au build entre ces deux exécutions.

## Premier jour guidé

Le guide apparaît après l’arrivée d’un nouveau joueur. La carte indique l’étape et le repère suit le lieu de la prochaine action. Le comptoir vend une vraie trouvaille et remet la canne une fois la vente confirmée. La berge guidée propose une prise à toute heure et en toute saison. Le premier jour se termine sur le don à Pistache.

Le module `journey` sauvegarde la progression avec l’action qui l’a fait avancer. Un retour au comptoir permet de remplacer une canne perdue. Une prise relâchée ou vendue avant le don ramène le joueur à la pêche. Les sauvegardes créées avant le guide s’ouvrent directement dans le village.

`npm run check` passe avec **128/128 tests** et **203 assets** vérifiés. La [recette du premier jour](../../../scripts/review-game-journey.mjs) est incluse dans `--set village`. Les essais avec trois nouveaux joueurs prévus au plan 021 restent à faire avant la publication.

Sur Chrome et le build HTTPS local, la recette termine le parcours en **45 s au clavier**, un soir d’hiver, et **43 s en tactile simulé à 390 px**, un après-midi d’été. Au clavier, la recette recharge après la vente puis après le don. Elle vérifie les pépites, la quantité de cannes et l’espèce enregistrée à la Bonbonthèque. La recette d’arrivée confirme qu’une ancienne sauvegarde reprend avec ses 321 pépites et que le lien de composition ouvre le Studio. Les deux rapports ne contiennent aucune erreur JavaScript ni de rendu. Ils sont dans `artifacts/beta/first-day-https/` et `artifacts/beta/first-day-arrival-regression/`.
