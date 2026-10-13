# Grok — U6/U7, recette et correctifs ciblés du studio

Le propriétaire demande de continuer. Les rapports U1–U5 annoncent leur livraison et `npm run check` exit0. Les processus précédents sont terminés. Tu reprends seul cette session, sans édition concurrente Codex. Priorité : éprouver le studio qui existe, corriger uniquement les défauts reproduits, produire les preuves manquantes. Ne pas ajouter de fonctionnalités ou lancer une refonte supplémentaire.

## Démarrage et limites

Lire AGENTS.md, `.ui-craft/brief.md`, `.ui-craft/tokens.md`, les retours `docs/grok/retour-ux-suite-2026-09-27.md`, `retour-ux-avance-2026-09-27.md` et leurs rapports de vérification. Lire et appliquer `/Users/legoussejerome/.agents/skills/fixing-accessibility/SKILL.md` pour cette passe. Vérifier branche et diff initial ; conserver les modifications suivies/non suivies, aucun reset/stash/clean/restore/commit/push/déploiement. Branche attendue `codex/grok-g10-a11y` dans `/Volumes/Dev/Code/Jelly-text`.

Commencer par `portly status`, réutiliser Jelly Text/dev5273. Tests, captures et autres commandes bornées passent par `portly temp` puis `portly wait`. Pas de serveur ou navigateur persistant lancé hors Portly, ne toucher aucun autre projet. Aucun sous-agent, dépendance, installation, changement de modèle ou de permission. Réutiliser les moyens de recette disponibles ; le MCP Playwright8932 était indisponible mais ton Chrome dédié fonctionnait.

Fichiers de production autorisés : composants `src/ui/**` directement concernés par un défaut constaté, styles associés dans `src/style.css`, tests ciblés correspondants. Pas de réécriture massive de la couche UI. `src/input.ts` : seulement si un défaut d'attribution Escape du lot U1 est reproduit, avec sa non-régression ; aucune extension aux gestes moteur. `src/runtime.ts`, services, app, renderer, physique, SDF et matériau restent hors périmètre. Tout défaut de ces couches devient une reproduction documentée et un besoin précis.

Créer immédiatement `docs/grok/etat-ux-qualite-2026-09-27.md` puis le tenir à jour à chaque étape. Budget de processus90minutes. Laisser l'état exact avant un arrêt, ne pas promettre la réussite globale.

## U6 — audit pratique d'accessibilité du chrome

Faire une passe réelle, pas seulement une recherche textuelle ni un test MiniDOM. Desktop1280×720, étroit390×844 et320×568. Vérifier aussi une présentation agrandie si l'outil le permet réellement ; une simple largeur320 n'est pas un test de zoom200% et doit être nommée correctement.

Parcours prioritaires : toolbar → Ajouter/texte → fermeture ; Aide compacte/complet → fermeture ; Réglages → menu mobile → sections ; galerie découverte/tests ; qualité/réglages avancés ; Export. Parcourir au clavier réel Tab/ShiftTab/Entrée/Espace/Escape et flèches dans les widgets qui les requièrent. Vérifier focus visible, nom accessible exact, labels reliés, champs et erreurs compréhensibles, ordre cohérent, absence de focus dans surfaces cachées ou détails repliés, absence de piège, focus restitué au bon initiateur. Une surface non modale ne doit pas se voir imposer arbitrairement un focus trap.

Examiner le DOM d'accessibilité : pas d'IDs dupliqués ou références aria cassées, rôle cohérent avec élément natif, états sélectionné/désactivé/expanded fidèles. Les titres et radios ont une sémantique correcte. Ne pas ajouter de l'ARIA partout si HTML natif suffit. Attention aux libellés visibles ajoutés dans la toolbar : pas d'annonce doublée par les noms d'icônes.

Contraste : mesurer les couleurs calculées et la composition alpha pour quelques contrôles critiques (texte normal, secondaire, sélection, focus, boutons Ajouter/Exporter), au lieu de juger une capture à l'œil. Si tu cites un seuil normatif, utiliser une source officielle exacte et accessible, sinon donner simplement les ratios mesurés sans certification. Les contrôles désactivés sont un cas distinct, ne pas éclaircir toute la palette sur une fausse règle. Maintenir l'identité actuelle.

Écran étroit : les actions et champs doivent être atteignables, la page ne doit pas déborder, seul le rail prévu peut défiler. Vérifier aide complète et popover Ajouter à320×568, fermeture accessible même avec contenu long. Les interactions tactiles émulées, si réellement exercées, doivent être séparées d'une validation téléphone physique. Ne jamais annoncer cette dernière.

Respect de reduced-motion pour les effets UI : inspecter et tester si l'outil disponible permet l'émulation. Ne pas modifier ou requalifier le comportement du personnage. Sans lecteur d'écran réellement utilisé, noter ce volet non testé : DOM et clavier ne valent pas certification avec VoiceOver.

Corriger uniquement les défauts reproductibles dans le périmètre. Pour chaque défaut : état initial, geste, attendu/observé, cause, petit correctif et preuve après. Tests ciblés pour la régression fonctionnelle, pas des tests qui ne font que recopier les styles.

## U7 — preuve du PNG réellement téléchargé et parcours complet

L'export produit un aperçu1080×1080, mais le fichier sur disque n'a pas encore été vérifié. Utiliser le navigateur de test dédié et un répertoire de téléchargement dans `artifacts/ux-qualite-2026-09-27/downloads/`, pas le dossier personnel de l'utilisateur.

Faire un export carré1080 puis un portrait9:16 grand côté2160 par les vrais contrôles UI. Pour chaque export : attendre le véritable événement ou fichier, relever le chemin final, la signature PNG, les dimensions décodées (portrait attendu1215×2160), taille non nulle et nom. Ouvrir et inspecter le vrai fichier produit, pas seulement l'aperçu ou le screenshot de la page. Vérifier qu'il ne contient pas le chrome UI et que la scène n'est pas vide. Ne pas fabriquer ou réencoder un fichier pour le présenter comme celui de l'app.

Vérifier la cohérence aperçu/statut et le retour à la scène : changer ratio conserve l'ancien aperçu explicitement marqué précédent jusqu'au résultat suivant ; pas de succès avant génération ; sélection/document ne sont pas modifiés par les réglages d'export. Annulation/refus : utiliser les tests de service/mock existants s'il n'est pas possible de provoquer ce cas sans artifice dans le navigateur ; l'indiquer comme tel.

Si le téléchargement est inaccessible avec les outils disponibles, s'arrêter à la preuve observée et documenter la limite. Aucun changement du moteur ou du service pour contourner l'absence d'événement de téléchargement. Le libellé « Téléchargement lancé » reste juste même si ta recette vérifie cette fois un fichier.

## Clôture

Tests ciblés après correctifs, puis `npm run check` une seule fois sur la version finale. Si aucun fichier de production n'a changé depuis la validation précédente, ne pas relancer tous les tests pour remplir le rapport : les nouveaux parcours/proofs suffisent. Ne pas transformer l'avertissement Vite de taille du chunk en erreur ou en optimisation acquise.

Captures/preuves `artifacts/ux-qualite-2026-09-27/`, préserver tous les anciens artefacts et inspecter les images sauvegardées. Écrire `docs/verification/ux-qualite-2026-09-27.md` et `docs/grok/retour-ux-qualite-2026-09-27.md` :

- défauts trouvés, corrigés et restants, avec gravité et reproduction ;
- fichiers réellement modifiés par cette passe ;
- commandes, versions, viewports, codes de sortie et fichiers PNG examinés ;
- distinction MiniDOM / vrai navigateur / émulation / non testé ;
- bref bilan U1–U7, sans s'attribuer les changements antérieurs ;
- reste à faire limité aux éléments concrets, notamment téléphone physique et lecteur d'écran si non exercés.

N'annoncer ni conformité WCAG complète, ni parité concurrentielle, ni tâche terminée si une étape est non vérifiée. Aucun U8 à inventer. Commencer maintenant, avancer jusqu'à la livraison ou au blocage explicite documenté.
