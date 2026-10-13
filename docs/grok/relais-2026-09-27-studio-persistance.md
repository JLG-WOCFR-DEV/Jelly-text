# Grok — U8/U9 : retrouver sa création et terminer la recette export

Le propriétaire demande de continuer à t'envoyer du travail. U1–U7 sont livrés selon tes rapports. Codex a lu les retours ; U6/U7 n'ont changé aucun fichier de production. Cette mission succède au processus terminé `tmp_7563ef23`, sans travail concurrent.

## Cadre

Lire AGENTS.md, `.ui-craft/brief.md`, `.ui-craft/tokens.md`, les retours U1–U7 et les contrats des composants concernés. Checkout `/Volumes/Dev/Code/Jelly-text`, branche attendue `codex/grok-g10-a11y`. Conserver tous les changements suivis/non suivis. Aucun reset/stash/clean/restore/changement de branche/commit/push/déploiement. Aucun sous-agent, dépendance, nouveau framework ou modification des permissions. Le renderer, la matière, le visage et la physique restent hors périmètre.

Commencer par `portly status`, réutiliser Jelly Text/dev5273. Tous les tests, captures et autres commandes bornées passent par Portly temp/wait. Ne pas lancer un autre serveur ni toucher aux autres projets. Réutiliser le navigateur dédié de recette, jamais le profil et les compositions de l'utilisateur. Le connecteur8932 était indisponible ; ton navigateur de test dédié fonctionnait.

Créer tout de suite `docs/grok/etat-studio-persistance-2026-09-27.md`. Mettre à jour après chaque étape. Processus borné90minutes. Finir la recette utile et les corrections ciblées, sans inventer de nouveau chantier.

## U8 — parcours bibliothèque locale / fichier de composition

Objectif : vérifier qu'une personne retrouve réellement sa création et que le chrome l'explique clairement. Composants à lire : `src/ui/save-dialog.ts`, `src/ui/library-panel.ts`, `src/ui/import-dialog.ts`, leur montage dans `src/ui/chrome.ts`. Tests existants : verify-ui-save/library/export et les contrats/services associés. Ne pas repartir sur une implémentation neuve : ces fonctions existent déjà.

Périmètre de modification : ces trois composants, branchement UI limité, styles associés et tests ciblés. Pas de changement de `SceneDocument`, codec, IndexedDB, bibliothèque de service ou formatJSON. Un défaut dans ces couches devient une reproduction documentée avec état avant/après ; ne pas le masquer par un succès UI.

Recette réelle dans un profil de navigateur temporaire séparé, avec uniquement tes créations de test :

1. État vide : le bouton « Enregistrer cette composition » mène au nom/action utiles, avec focus visible. Aucun message contradictoire « vide »/« aucun résultat » simultané. Nommer une création « Étude gelée — test U8 » et enregistrer une copie via l'UI. Vérifier la ligne et l'état de succès accepté.
2. Recharger complètement la page dans le même profil. Retrouver la création dans la bibliothèque et la charger par l'UI. Vérifier au moins nom, nombre/type d'objets et paramètres effectivement sérialisés. Les positions/temps de simulation peuvent évoluer : ne pas exiger une identité de toutes les vitesses, exclues par le contratJSONv1. Énoncer les champs comparés.
3. Dupliquer puis renommer une copie avec les actions existantes. Vérifier filtrage sur le nom et retour à la liste, distinction entre liste vide et filtre sans résultat. Supprimer seulement une copie créée pour ce test, puis utiliser Annuler pour la récupérer. Aucune purge, aucun effacement global IndexedDB/localStorage et aucune suppression dans le profil utilisateur.
4. Exporter la composition JSON par l'interface dans `artifacts/studio-persistance-2026-09-27/downloads/`. Lire le fichier réellement téléchargé, valider le schéma attendu sans le réécrire. Charger une autre fixture de test puis réimporter ce fichier par le vrai contrôle fichier. Comparer les champs sérialisés pertinents et la scène réelle. Pas d'injection de succès ni d'appel direct au store à la place du parcours.
5. Import invalide : produire un petit fichier de test invalide dans les artefacts (JSONmalformé ou version inconnue), tenter l'import via l'UI, vérifier erreur visible, aucune perte de la composition en cours et possibilité de réessayer. Ce sont des fichiers synthétiques de test locaux, pas des données utilisateur à envoyer à un site tiers.
6. Clavier et390×844 : nom, sauvegarde, filtre et actions de ligne atteignables, pas de menu ou état caché dans la tabulation, focus cohérent après suppression/restauration. Si le dernier élément focalisé est remplacé lors d'un refresh, vérifier où va réellement le focus.

Stockage indisponible/quota : garder les tests simulés existants et vérifier qu'ils expriment une erreur visible et une alternative exportJSON honnête. Ne pas remplir le disque ni altérer les droits du navigateur pour obtenir cette erreur. Si ce cas n'est pas exercé dans le vrai navigateur, l'indiquer clairement.

Si la recette révèle une confusion concrète, corriger petit : par exemple exprimer « dans ce navigateur » au bon endroit, expliquer la différence entre composition réouvrable et PNG, simplifier un détailJSONv1 sans masquer que les vitesses ne sont pas préservées. Aucune nouvelle modale de confirmation, onboarding ou refonte gratuite. Garder l'export de secours en cas de quota et les erreurs de service utiles.

## U9 — annulation réelle d'un export si observable

Le carré1080 et portrait2160 ont déjà été téléchargés et inspectés sur disque dans U7 : ne pas refaire ces deux preuves. La seule lacune est l'annulation dans le navigateur ; jusqu'ici elle est prouvée par le test simulé.

Essayer au maximum deux fois un export réel2160 depuis une scène de test raisonnable, et activer Annuler seulement si le contrôle est réellement disponible. Aucun ralentissement artificiel du service, changement du moteur, patch d'horloge, énorme scène ou boucle de tentatives pour forcer une preuve. Si l'export est trop rapide pour être annulé, noter « fenêtre d'annulation non observée » et conserver la preuve simulée ; ce n'est pas automatiquement un bug.

Si l'annulation est acceptée : vérifier statut final, absence de faux succès pour cette requête, boutons redevenus utilisables, conservation de la scène et possibilité d'un export suivant. Distinguer un artefact antérieur encore affiché d'un résultat annulé. Si le résultat arrive avant la demande, le documenter comme un export terminé, pas comme une annulation réussie.

Modifications permises seulement dans `src/ui/image-export-dialog.ts` et tests si un défaut UI reproductible apparaît. Aucun changement de services/runtime/GPU. Un défaut plus profond doit être transmis avec la chronologie et la preuve.

## Validation et livraison

Appliquer le skill Fixing Accessibility déjà utilisé pour toute correction de contrôle, focus, formulaire ou erreur. Réutiliser les tests existants ; ajouter un test seulement s'il protège un défaut réellement corrigé ou un invariant manquant du parcours.

Après des modifications : tests ciblés, puis une validation `npm run check` finale. Si aucun source ne change depuis le précédent check, ne pas relancer toute la suite inutilement. Ne pas mélanger les jobs en échec d'autres projets avec Jelly Text. Avertissement de taille Vite connu.

Conserver captures et fichiers de preuve dans `artifacts/studio-persistance-2026-09-27/` ; inspecter les fichiers enregistrés. Ne pas modifier/réencoder les originaux téléchargés pendant l'inspection. Aucun fichier dans les Téléchargements personnels.

Rapport `docs/verification/studio-persistance-2026-09-27.md` et retour `docs/grok/retour-studio-persistance-2026-09-27.md` : parcours, observé/attendu, défauts/correctifs, fichiers modifiés, commandes et codes de sortie, preuve de rechargement et aller-retourJSON, annulation réelle ou non observée. Distinguer MiniDOM, service simulé et vrai navigateur.

Conclure avec les défauts concrets restant à traiter et les validations externes restantes (téléphone physique, lecteur d'écran non exercés). Ne pas annoncer une certification ou une parité concurrentielle. Ne pas étendre de toi-même la mission à U10. Commence maintenant.
