# État — UX avancée — 27 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d358`. Serveur `Jelly Text/dev` sur `http://127.0.0.1:5273/`. Pas de commit.

## U1–U3

Déjà en place, non refaits. Marqueurs lus dans le source : `openMenuOwnsEscape`, `help-compact`, `scene-discovery`. Preuves : `docs/verification/ux-suite-2026-09-27.md`. Rien n’était resté ouvert.

## U4

Statut : fait.

Qualité du rendu en tête du panneau (Lumière). Moteur, profils, résolution observée et pause sous `<details>` « Réglages avancés ». L’avertissement de composition initiale est au-dessus du bouton Repartir. Aucun changement de moteur sur la scène d’accueil.

Preuves : `verify-ui-engine.ts`, 46 assertions, Portly `tmp_5aa16032`, exit 0. Chrome `tmp_8b674cc8`, exit 0. Captures `artifacts/ux-avance-2026-09-27/01` à `05`.

## U5

Statut : fait.

Statuts courts : Préparation, Préparation de l’image, Image prête, Téléchargement lancé, Export annulé, message d’erreur du service. L’aperçu et les dimensions lues sur l’image restent la preuve. Le fichier sur disque n’est pas affirmé.

Preuves : `verify-ui-export.ts`, 40 assertions, Portly `tmp_2e1eb08c`, exit 0. Chrome `tmp_28c9c34f` : PNG 1080×1080, statut « Téléchargement lancé · jelly-1080.png », scène encore visible. Capture `07-after-export.png`. Le fichier téléchargé n’a pas été ouvert sur le disque.

## Vérification globale

Portly `tmp_9af8c662`, `npm run check`, exit 0. Avertissement Vite sur un chunk d’environ 1 228 kB.

## Reprise

Rien n’est en cours.
