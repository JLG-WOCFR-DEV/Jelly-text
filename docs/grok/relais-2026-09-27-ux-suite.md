# Grok — suite UX, trois lots séquentiels

Le propriétaire demande le27septembre de continuer à t'envoyer du travail pour préserver ses tokens Codex. Tu es autorisé à implémenter les trois lots ci-dessous dans le checkout courant. Codex ne modifie pas ces fichiers en parallèle. Ne te limite pas à proposer un plan. Ne lance aucun sous-agent.

## Contexte et règles

- Dépôt `/Volumes/Dev/Code/Jelly-text`, branche attendue `codex/grok-g10-a11y`. Vérifier la branche et le diff initial ; ne pas changer de branche. L'arbre contient de très nombreux changements légitimes non commités, suivis et non suivis. Aucun reset, stash, clean, restore, snapshot, suppression du travail précédent, commit, push ou déploiement.
- Lire `AGENTS.md`, `.ui-craft/brief.md`, `.ui-craft/tokens.md`, `docs/grok/retour-ui-refresh-2026-09-26.md` et `docs/verification/ui-refresh-2026-09-26.md`. Appliquer le skill UI Craft situé `/Users/legoussejerome/.agents/skills/ui-craft/SKILL.md` pour les lots visuels. Ne pas refaire un audit global ou les anciens lots personnage.
- Portly obligatoire : commencer par `portly status`, réutiliser `Jelly Text/dev` à `http://127.0.0.1:5273/`. Tests/builds/scripts navigateur bornés avec `portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text --timeout 10m`, puis `portly wait <id>`. Pas de lancement direct de serveur ou navigateur persistant hors Portly. Aucun autre projet/serveur à modifier.
- Pas de dépendance, framework ou store ajouté. Garder les tokens actuels, l'accent vert unique et les commandes publiques. Ne pas modifier renderer, matière, visage, physique, SDF, Three, export ou schéma de données pour faciliter ce lot.
- Permissions ordinaires : aucun always-approve/bypassPermissions ou modification de la configuration de sécurité. Si bloqué, documenter le blocage et avancer sur un lot indépendant autorisé.
- La comparaison concurrentielle complète et le téléphone physique ne sont pas acquis. Ne pas les annoncer testés. Aucun sondage web nécessaire.

## État acquis

Ton précédent lot a corrigé la restauration du focus lors d'une fermeture externe du panneau dans `src/ui/shell.ts`. Shell45 assertions, toolbar27, accessibilité36, `npm run check` exit0 (Portly `tmp_be633e6d`). Les captures finales11–21 existent dans `artifacts/ui-refresh-2026-09-26/`. Le nouveau studio, la barre nommée, l'export image prioritaire et les styles blancs/verts sont déjà implémentés : préserver ce travail.

## Lot U1 — Escape du menu mobile, priorité absolue

Reproduction documentée : viewport390×844 → Réglages → bouton Sections des réglages → Escape. Actuellement la feuille entière se ferme et le focus tombe sur BODY. Résultat attendu : seul le menu se ferme, la feuille et sa section restent ouvertes, focus sur le bouton Sections des réglages. Un deuxième Escape ferme ensuite la feuille et retourne à son initiateur.

Cause connue : `PlayInput` écoute keydown en capture sur window (`src/input.ts`) et appelle `input.onEscape`; le runtime ferme le panneau avant que le menu traite la touche. Les tests MiniDOM du menu seuls ne reproduisent pas ce parcours.

Exception précise aux anciennes réservations : tu peux maintenant modifier `src/input.ts` UNIQUEMENT pour l'attribution de la touche Escape entre surfaces UI et scène, ainsi que `scripts/verify-input.ts`. Tu peux modifier `src/ui/menu.ts`, `src/ui/shell.ts` et leurs tests si utile. `src/runtime.ts` reste hors périmètre : lire permis, pas de modification sans signaler le besoin.

Concevoir le changement minimum fondé sur les propriétaires réels des événements. Ne pas empêcher Escape d'annuler une prise active ou de quitter Explorer depuis son bouton. Ne pas transformer toutes les touches en shortcuts UI. Attention à `emptySceneCaptureShortcut`, aux champs non vides, à l'IME, aux transactions de sliders, au popover Ajouter et à l'aide. Ne pas ajouter un preventDefault global pour masquer le bug.

Tests significatifs : menu ouvert→Escape→menu fermé/feuille ouverte/focus déclencheur ; second Escape→feuille fermée/focus initiateur ; Escape scène annule toujours une prise ; Explorer quitte toujours quand la commande possède encore le focus ; Ajouter et aide se ferment correctement ; texte non vide reste protégé. Conserver sélection/document. Tester le chemin réel avec PlayInput en capture ET menu, pas seulement le mock du shell.

Livrer ce correctif et ses preuves avant d'entamer U2. Si une dépendance hors périmètre bloque, écrire une reproduction précise et poursuivre U2 sans bricolage.

## Lot U2 — accueil discret et aide à deux niveaux

Actuel : `src/ui/help.ts` affiche au premier usage une carte contenant12 rubriques, puis autofocus sur Compris sur desktop. La carte cache la création avant le premier geste.

Objectif : offrir immédiatement la scène avec une courte aide utile. Premier usage : une petite surface non modale, maximum trois indications courtes (Ajouter, Déplacer, Malaxer), avec accès explicite à l'aide complète et fermeture. Garder la scène visible et utilisable. Ne pas déplacer le focus automatiquement à l'ouverture de cet accueil et ne pas ouvrir le clavier mobile. Aucun tour guidé bloquant, carrousel, minuterie ou suivi analytics.

L'aide complète reste disponible via le bouton Aide existant et présente tous les gestes/limites réellement disponibles. Une ouverture volontaire peut gérer le focus ; fermer rend le focus au déclencheur. Les éléments cachés sortent de la tabulation. Respecter reduced-motion et44px sur les commandes. Respecter `HELP_STORAGE_KEY` existant : un utilisateur ayant déjà fermé l'aide ne doit pas être réaccueilli. Stockage absent ou qui lève une erreur ne doit pas casser l'interface.

Fichiers autorisés : `src/ui/help.ts`, branchement limité dans `src/ui/chrome.ts`, styles associés dans `src/style.css`, tests help/shell/a11y ciblés. Éviter d'élargir l'API de tous les composants. Assurer que `reportOcclusion` reflète la surface réellement visible lors du passage compact→complet→fermé afin que le cadrage ne reste pas réservé à l'ancien grand panneau.

Vérifier première visite, retour utilisateur, ouverture Aide volontaire, compact→complet, Escape, fermeture, storage qui échoue, desktop/mobile. Captures avec vraie scène ; pas de texte annonçant une fonction absente.

## Lot U3 — galerie Scènes compréhensible

Actuel : composant `src/ui/scene-picker.ts` (à lire), fixtures existantes. La liste mélange découvertes du produit, démonstrations et tests de charge/laboratoire, avec du texte technique répétitif.

Objectif : rendre les scènes ordinaires faciles à choisir. Présenter en premier un petit groupe de scènes de découverte issues des fixtures existantes : personnage, lettres, jeu de matière si elles sont disponibles. Donner un titre court et une phrase utile décrivant ce que l'utilisateur peut essayer. Mettre les tests de charge/laboratoire dans une section secondaire repliée « Tests et laboratoire ». Ne retirer aucune scène existante. Ne pas inventer de fixture ou de simulation ; conserver les contraintes/capacités moteur et commandes de chargement.

Conserver clairement le remplacement de composition, l'état sélectionné, la réinitialisation et l'annulation quand réellement disponible. Ne pas annoncer « Annuler » si l'historique du moteur ne le permet pas. Pas de vignettes générées trompeuses : réutiliser les aperçus actuels ou les améliorer avec les données déjà disponibles, sans ajouter de captures moteur, de dépendance ou de bitmap distant.

Fichiers autorisés : `src/ui/scene-picker.ts`, métadonnées purement éditoriales du catalogue UI si nécessaire, styles associés et tests scènes. Les fixtures physiques et documents de simulation ne doivent pas changer. Tous les états incompatibles/busy doivent rester honnêtes et accessibles.

Vérifier sélection et chargement d'une scène de découverte, retour par Annuler en hybride, accès aux tests repliés au clavier, états désactivés selon capacité, mobile390×844 et desktop1280×720. Le changement de sélection visuelle doit refléter l'état accepté de l'app, jamais une réussite fictive.

## Organisation, vérification, livraison

- Lots séquentiels U1→U2→U3. Pas de travail concurrent sur les fichiers partagés. Arrêter l'élargissement dès que les critères sont remplis.
- Réutiliser ton moyen de recette Chrome dédié qui fonctionnait le26septembre. Le connecteur Playwright8932 était indisponible ; ne pas supposer qu'il est revenu ni altérer un navigateur utilisateur. Tous les processus temporaires doivent être bornés et gérés par Portly. Rendre explicite toute recette impossible.
- Tests ciblés après chaque lot ; une fois les trois stabilisés, `npm run check` via Portly. Corriger les régressions du périmètre. L'avertissement Vite sur la taille du chunk n'est pas une erreur ni une optimisation accomplie.
- Captures neuves `artifacts/ux-suite-2026-09-27/`, avant/après pour accueil et galerie, menu mobile après Escape. Conserver tous les anciens artefacts. Inspecter les fichiers réellement capturés.
- Tenir `docs/grok/etat-ux-suite-2026-09-27.md` à jour après chaque lot : statut, fichiers, commandes, preuves, blocages. En cas d'arrêt budget/timeout, ce document doit permettre une reprise exacte.
- Rapport final `docs/grok/retour-ux-suite-2026-09-27.md` et recette `docs/verification/ux-suite-2026-09-27.md`. Distinguer tests unitaires, tests runtime réels et non vérifié. Citer tous les fichiers modifiés par cette session, ne pas s'attribuer le diff antérieur.
- Le reste à faire doit être court et priorisé : réglages avancés simplifiés (prochain lot, PAS à faire ici), validation tactile physique, audit accessibilité complet. Ne pas annoncer de parité concurrentielle.

Commence maintenant par U1, puis continue les deux lots suivants tant que le temps le permet. Ne demande pas une validation intermédiaire pour les modifications réversibles déjà autorisées ci-dessus.
