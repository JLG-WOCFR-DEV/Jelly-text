# G16 — Lecture et animation

28 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Chrome headless, profil temporaire, jamais le profil de l’utilisateur. Pas de commit.

Le panneau est `src/ui/animation-panel.ts`, branché dans l’onglet Export. Cette passe n’a pas modifié de fichier de production. Trois couches restent distinctes : MiniDOM, service simulé, navigateur réel.

## MiniDOM

`scripts/verify-ui-animation.ts`, 42 assertions, Portly `tmp_358a6154`, exit 0. Le service y est simulé.

Sans la commande, enregistrer, lire et exporter restent désactivés. Le texte au repos ne parle pas de boucle ni de 60 i/s. La durée affichée vient de la timeline du service. Un export long rend Annuler visible, puis « Export annulé. Aucune nouvelle archive complète. » Une scène marquée modifiée refuse le retour au début avec le message du service. `npm run check` de cette version du panneau : Portly `tmp_561b98f5`, exit 0. Chunk `dist/assets/index-CpelRr-O.js`, 1 228,40 kB. L’avertissement de taille Vite est celui déjà connu.

## Navigateur

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Repos | Lecture et export inactifs, Annuler caché, ZIP 30 i/s seulement | Export et lecture désactivés, Annuler caché. Texte « archive ZIP de PNG à 30 i/s ». Ni 60 i/s, ni MP4, ni WebM, ni fond transparent. `tmp_7ca34520` |
| Enregistrer puis arrêter | Mode Enregistrement, puis clip prêt | « Un enregistrement est prêt. » Fichier de gestes `jelly-gestes.json` téléchargé à l’arrêt |
| Lecture | Mode Lecture, enregistrer et exporter inactifs | Les deux boutons désactivés. Statut de timeline « Lecture · 0.0 / 0.7 s » |
| Pause pendant la lecture | Pause reste utilisable et fige le temps | Nom accessible « Pause lecture », puis « Reprendre la lecture », `aria-pressed` vrai. Le statut reste `0.0 / 0.7 s` sur deux lectures espacées. Capture `artifacts/g16-animation/02-pause-lecture.png` |
| Arrêter la lecture | Retour à la scène interactive | Mode « Simulation libre » |
| Scène modifiée | Retour au début refusé, motif visible | Texte passé de `JELLY` à `JE`. Statut : « La composition a changé depuis l’enregistrement. Utilise Lire pour revoir le clip sans remplacer cette composition. » Capture `03-scene-changed.png` |
| Lire après ce refus | La composition éditée reste | Avant, pendant et après la lecture, le champ texte reste `JE`. Nom de composition `JELLY`. Portly `tmp_ed868fdd`, exit 0 |
| Export annulé | Annuler seulement s’il est là, pas de faux succès | À 69 ms, bouton visible. « Export annulé. Aucune nouvelle archive complète. » Aucun ZIP pour cette requête. Focus revenu sur l’export. Portly `tmp_1f76bf53` |
| Export suivant | ZIP réel, scène conservée | `animation-cancel/jelly-animation.zip`, signature `504b0304`, 5 126 141 octets, 24 images, 753,4 ms, 1080 × 788 px, 30 i/s. Scène `JELLY` |

Le ZIP et l’annulation viennent du passage précédent, dossier `artifacts/studio-persistance-2026-09-27/animation-cancel/`. Ils n’ont pas été refaits ni réencodés. La pause, les formats et la scène modifiée sont le passage `artifacts/g16-animation/`, Portly `tmp_7ca34520`, exit 0.

## Hors de cette passe

Téléphone physique. Lecteur d’écran. 30 i/s mesuré sur un téléphone. Drag Malaxer complet. HTTPS avec le certificat auto-signé. Ce n’est pas une certification.
