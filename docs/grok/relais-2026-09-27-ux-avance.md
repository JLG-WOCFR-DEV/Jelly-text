# Suite séquentielle Grok — U4 et U5

Le propriétaire demande encore de continuer à déléguer du travail UX/UI. Ce plan est lancé APRES la fin réussie du processus Portly U1–U3, pas en parallèle. Tu reprends la même session Grok dans `/Volumes/Dev/Code/Jelly-text`.

## Avant tout

Lire `docs/grok/relais-2026-09-27-ux-suite.md`, l'état et le retour de U1–U3 s'ils existent, puis vérifier les modifications effectives. Le succès d'un processus ne prouve pas l'achèvement de tous ses lots. Si U1–U3 sont incomplets, finir ces lots dans leurs limites avant U4–U5. Si bloqués, enregistrer la reproduction et ne pas dissimuler le défaut. Ne pas refaire les travaux validés.

Écrire immédiatement `docs/grok/etat-ux-avance-2026-09-27.md`, puis actualiser après chaque lot. Reporter ce qui reste de U1–U3 avant de commencer la suite. Ne pas attendre la fin pour laisser une trace.

Conserver la branche courante `codex/grok-g10-a11y` et les nombreux fichiers modifiés/non suivis. Aucun reset, stash, clean, restore, commit, push, publication, installation de dépendance, changement de modèle ou de permissions. Pas de sous-agents. Aucun travail moteur/physique/matière/visage. Codex ne modifie pas ces composants en parallèle.

Lire AGENTS.md et utiliser exclusivement Portly pour serveurs et commandes bornées. `portly status` puis serveur sain existant `Jelly Text/dev` à5273. Tests via `portly temp` puis `portly wait`. Ne toucher aucun autre projet. Conserver les tokens `.ui-craft/` et appliquer UI Craft déjà lu. Réutiliser les outils navigateur qui fonctionnent, sans installation ni altération du navigateur personnel. Aucun contournement de contrôle ou permission.

## U4 — rendre les réglages courants faciles à trouver

Fichiers principaux : `src/ui/engine-panel.ts`, branchement `src/ui/chrome.ts`, styles associés et `scripts/verify-ui-engine.ts`/a11y. Lire la structure réellement présente après U1–U3 avant de modifier.

Problème actuel : le panneau « Moteur et qualité » présente d'abord un long paragraphe technique, le changement de moteur avec redémarrage, puis seulement la qualité du rendu. Les profils de laboratoire et les nombres de particules font partie du parcours ordinaire.

Résultat attendu : qualité de rendu facilement accessible, avec Auto/Éco/Équilibré/Élevé et une phrase utile. Regrouper moteur, profils du laboratoire et mesures techniques sous une section native repliable « Réglages avancés ». Garder les commandes existantes et toutes les informations nécessaires à la décision, mais les placer près du contrôle concerné. Pas de système d'onglets ou de modale supplémentaire.

Contraintes indispensables :

- Conserver les valeurs enum, capacités moteur, IDs de test autant que possible, gestion busy et réactions aux refus.
- Le changement de moteur ou profil repart de la composition initiale : cet effet doit être explicitement visible AVANT le bouton d'application. Ne jamais appliquer automatiquement lors de la sélection ou à l'ouverture de la section.
- La limite laboratoire à3objets, le profil Léger, le coût supérieur des autres profils et l'absence de qualification30fps doivent rester compréhensibles au bon endroit. Ne pas promettre de performance ni retirer une restriction.
- La qualité modifie le rendu, pas la physique. Auto ne signifie pas qualité maximale. Ne pas déduire une résolution observée d'un budget théorique.
- Garder les brouillons engineDraft/profileDraft et cancelDraft cohérents. Replier la section ne doit ni exécuter une commande ni laisser des contrôles invisibles dans la tabulation. En cas d'erreur, l'utilisateur doit pouvoir retrouver le contrôle responsable ; éviter une erreur cachée.
- Ne pas déplacer tous les réglages dans Debug ni supprimer les réglages utiles. Pas de second store ni de persistance nouvelle pour l'état du détail.

Tests ciblés : qualité acceptée/refusée et affichage de la vraie valeur ; sélection d'un moteur sans application ; application explicite ; limite3objets ; busy ; annulation du brouillon ; clavier sur le disclosure ; état accepté conservé lors du repli/dépli. Recette desktop et390px, captures avant/après, sans forcer le moteur laboratoire sur une composition utilisateur non jetable.

## U5 — messages et états de l'export image

Fichiers : `src/ui/image-export-dialog.ts`, styles associés et tests export ciblés. Si nécessaire, textes de la section Fichier dans `src/ui/chrome.ts`. Aucun changement du service d'export, du format, du moteur, du téléchargement ou de la timeline.

Problème observé : l'export image est désormais accessible mais sa confirmation contient « Un téléchargement lancé n’est pas encore le fichier sur le disque », une explication interne lourde pour un utilisateur. Examiner les vrais états avant de simplifier.

Résultat attendu : libellés courts et distincts pour préparation, progression, image prête, téléchargement demandé, annulation et erreur. L'aperçu, le nom et les dimensions constituent la preuve du résultat disponible. Employer « Image prête » ou « Téléchargement lancé » selon le vrai événement, jamais « Enregistrée sur votre ordinateur » sans confirmation. Garder une commande de téléchargement réitérable quand l'artefact existe. Ne pas effacer un aperçu encore valide à cause d'un changement de texte, ni afficher l'ancien résultat comme celui d'une nouvelle requête.

Contraintes :

- Aucun succès prématuré, fausse progression, délai arbitraire ou changement des critères d'achèvement.
- Formats et tailles restent ceux réellement disponibles. Fond transparent et vidéo ne doivent pas apparaître comme disponibles.
- Annuler visible seulement quand l'action est possible, boutons busy cohérents, pas de double export. Erreurs actionnables à partir des erreurs existantes, sans masquer leur détail utile.
- aria-live sobre : ne pas annoncer une progression à chaque frame ; conserver l'information essentielle et la navigation clavier.
- Ne pas modifier le contrat d'export ni les types publics pour réécrire une phrase. Les éventuelles corrections fonctionnelles doivent rester dans la couche UI et être prouvées.

Tests : succès/aperçu, échec, annulation, commande refusée, réexport, dimensions annoncées issues de l'artefact. Recette réelle au moins un PNG : vérifier résultat non vide, dimensions et retour à la scène. Distinguer génération de l'image et présence du fichier sur disque ; si le téléchargement ne peut être observé, le signaler honnêtement.

## Livraison

Faire des tests ciblés après chaque lot, puis une seule validation `npm run check` finale via Portly après stabilisation. Pas de répétitions sans nouveau changement. L'avertissement Vite de taille du chunk n'est pas une régression de ce lot ni une optimisation acquise.

Captures dans `artifacts/ux-avance-2026-09-27/`, inspecter les vrais fichiers et ne pas écraser les anciennes. Rapport `docs/verification/ux-avance-2026-09-27.md`, retour bref `docs/grok/retour-ux-avance-2026-09-27.md`. Décrire modifications de CE lot, preuves et codes de sortie ; séparer tests fake, vraie recette navigateur et non vérifié. Liste courte des prochaines priorités : tactile physique, accessibilité complète, éventuels défauts reproduits. Ne pas ajouter un lot6 de toi-même.

Tu disposes d'un processus borné de90minutes pour cette suite. Prioriser un résultat propre et traçable plutôt que commencer une modification qui resterait sans test ; tenir le fichier d'état à jour. Aucun besoin de confirmation intermédiaire pour ce travail local explicitement autorisé.
