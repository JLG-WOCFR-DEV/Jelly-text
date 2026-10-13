# Améliorations de Jelly Text

Le 2 octobre 2026, six améliorations ont été réalisées pour rendre la composition plus facile à retrouver, à placer et à conserver. Le style ivoire et vert, les matériaux et les interactions physiques existantes restent la base du produit. Le serveur de développement vérifié est accessible à [Jelly Text](http://127.0.0.1:5273).

## Comparaison avec les références

La comparaison repose sur la documentation officielle de trois références complémentaires. Elle ne constitue pas un classement mesuré ni un audit de leurs applications connectées. Jelly Text a été examiné dans le navigateur sur le code courant du projet.

| Référence | Pratique documentée | Situation observée dans Jelly Text | Décision réalisée |
| --- | --- | --- | --- |
| [Spline et son interface](https://docs.spline.design/basics/understanding-splines-ui) | Une liste d’objets recherchable et des propriétés liées à la sélection. | La sélection dépendait du plateau ; aucun inventaire d’objets n’était disponible. | Ajouter une liste recherchable dans Studio et un éditeur de position de la sélection. |
| [Raccourcis de Spline](https://docs.spline.design/basics/keyboard-shortcuts) | Sélection globale, duplication et accès rapide aux fonctions d’édition. | Annuler et rétablir existaient ; la duplication demandait de retrouver le panneau Studio. | Ajouter les raccourcis Cmd/Ctrl+A, D, S et Maj+E. |
| [Womp](https://womp.com/index.html) | Création 3D dans le navigateur, travail de la matière et points de départ accessibles. | Les recettes, couleurs, scènes de départ et outils de gelée existaient déjà. La création textuelle passait encore par une validation tardive. | Conserver les matériaux et améliorer l’entrée du texte, la découverte du Studio et la sortie en image. |
| [Récupération dans Blender](https://docs.blender.org/manual/en/4.4/troubleshooting/recover.html) | Sauvegarde automatique pour réduire la perte de travail et reprise des fichiers. | La bibliothèque locale demandait une sauvegarde manuelle ; un rechargement relançait la scène d’accueil. | Sauvegarder automatiquement la composition validée et la reprendre au démarrage. |

Les priorités ci-dessous sont une appréciation des frictions observées dans Jelly Text, pas une mesure de performance des concurrents.

## Liste des améliorations réalisées

| Priorité | Amélioration | Résultat et preuve |
| --- | --- | --- |
| Haute | Accès direct au Studio | Le nom de la composition ouvre Studio en un clic. Le texte apparaît avant les autres sections. La planche d’expressions se consulte à la demande et la réinitialisation est placée à la fin. |
| Haute | Liste des objets | Chaque lettre, goutte, mascotte et obstacle possède une ligne. La recherche filtre les lignes ; Maj/Cmd/Ctrl-clic ajoute ou retire un objet. Les états sélectionnés sont annoncés avec `aria-pressed`. |
| Haute | Placement précis | Les coordonnées X, Y et Z sont saisies en centimètres. Une sélection multiple se déplace par son centre en conservant les écarts. L’application met la scène en pause. Un déplacement se restaure avec une seule annulation. Les alignements X et Z complètent l’alignement en hauteur. |
| Moyenne | Raccourcis d’édition | Cmd/Ctrl+A sélectionne tous les objets, D duplique la sélection, S sauvegarde le brouillon local, Maj+E ouvre Export. Les champs de texte, menus, gestes actifs, opérations en cours et l’exploration conservent leurs touches. |
| Haute | Sauvegarde automatique | Une composition modifiée est sauvegardée après 650 ms de stabilité. Le statut reste visible près du nom. Le démarrage valide le document avant de le restaurer. Un geste inachevé ne remplace pas le dernier brouillon ; une sauvegarde différée reprend même si le geste se termine sans déplacement. |
| Moyenne | Texte et export | L’ajout montre le texte normalisé, les caractères refusés et le nombre d’objets encore disponibles avant validation. Les compositions IME attendent leur fin. Le PNG propose aussi le portrait 4:5 ; l’image produite à 1080 px de grand côté mesure 864 × 1080 px. |

## Parcours vérifié

1. **Ouverture et accès au Studio — validé.** Le plateau reste dominant et le nom ouvre directement l’édition. Avant, la planche d’expressions précédait les outils de composition.
2. **Recherche et sélection — validé.** La recherche « Lettre J » a isolé une lettre. La sélection a ensuite activé les actions et les coordonnées. Les lignes filtrées sont cachées et retirées du parcours clavier.
3. **Placement et annulation — validé.** La lettre J a été placée à X = 10 cm. Les tests vérifient le centre d’un groupe, la conservation des écarts et la restauration de toutes les coordonnées par Annuler.
4. **Sauvegarde et reprise — validé.** Le texte GEL a été appliqué, sauvegardé avec Cmd+S, puis retrouvé après rechargement. Cmd+A a sélectionné les quatre objets de cette composition.
5. **Ajout et export — validé.** GEL€ affiche le caractère refusé et désactive la validation. L’export 4:5 a retourné une image chargée de 864 × 1080 px. Le navigateur a affiché le lancement du téléchargement ; son événement d’automatisation n’a pas fourni de chemin de fichier.
6. **Disposition mobile — validé sur navigateur à 390 × 844 px.** La largeur du document mesurée est de 390 px. Le Studio utilise sa feuille inférieure et la barre d’outils son défilement interne. Un appareil tactile physique et le clavier logiciel n’ont pas été qualifiés.

## Captures

Les captures proviennent de cette vérification, sur le serveur courant. Les vues avant et après permettent de situer les changements ; les autres montrent les états effectivement utilisés dans le parcours.

### Studio avant les améliorations

![Studio avant les améliorations](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/02-studio-before.png)

### Liste des objets et sélection finale

![Liste des objets dans le Studio amélioré](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/10-studio-final.png)

### Placement numérique

![Position de la lettre J à 10 centimètres](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/04-position.png)

### Composition reprise après rechargement

![Texte GEL repris depuis le brouillon local](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/05-recovered.png)

### Export portrait

![Export PNG portrait 4:5](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/06-export.png)

### Validation du texte

![Caractère non pris en charge expliqué avant validation](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/09-text-validation.png)

### Studio mobile

![Studio dans une largeur de 390 pixels](/Volumes/Dev/Code/Jelly-text/docs/verification/improvements-2026-10-02/08-mobile-studio.png)

## Vérifications et limites

`npm run check` a été exécuté via une tâche Portly bornée. Tous les tests, TypeScript, le build Vite et le contrôle des assets compilés passent. Les 56 assertions supplémentaires de `scripts/verify-authoring.ts` font désormais partie de la suite : reprise d’un document valide, stockage refusé ou plein, transaction différée, sélection, filtre, coordonnées, annulation, raccourcis et IME. `git diff --check` passe également.

Le build conserve l’avertissement existant sur la taille du bundle Three.js. Le JavaScript compressé passe de 357,44 ko avant les changements à 360,96 ko après, soit environ 3,52 ko supplémentaires. Le détecteur Impeccable signale des écarts de tokens déjà présents entre la feuille CSS et DESIGN.md ; cela ne constitue pas une qualification complète du système de design.

La sauvegarde utilise un seul brouillon par origine de navigateur. Plusieurs onglets partagent ce brouillon et le dernier qui sauvegarde prévaut. Les copies nommées restent dans la bibliothèque IndexedDB existante. Le brouillon conserve la composition, la caméra et les réglages, mais pas les vitesses instantanées, les champs de texte non appliqués ni l’historique d’annulation après fermeture. Un stockage indisponible affiche une indication et laisse l’export en fichier accessible.

Les captures et les contrôles clavier confirment les états décrits, mais ne prouvent pas une conformité complète aux règles d’accessibilité. Le calcul GPU du laboratoire, les performances sur d’autres cartes graphiques, l’export vidéo et les fonds transparents ne font pas partie de ces six améliorations.
