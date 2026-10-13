# État — qualité du studio — 27 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d358`. Serveur `Jelly Text/dev`, `http://127.0.0.1:5273/`. Pas de commit. Aucun fichier de production modifié dans cette passe.

## U1–U5

Déjà livrés. Non refaits. Le PNG sur disque manquait : c’est U7.

## U6

Statut : fait, sans correctif de code.

Audit Chrome headless, Portly `tmp_4cae192a`, exit 0. 1280×720, 390×844, 320×568 (largeur, pas un zoom 200 %). Zoom CSS 200 % de Chrome essayé à part. Contraste calculé, pas jugé à l’œil. Reduced-motion émulé : transitions à `none`. Pas de lecteur d’écran. Pas de téléphone.

Aucun défaut reproductible dans le chrome n’a exigé un changement. Détail dans `docs/verification/ux-qualite-2026-09-27.md`.

## U7

Statut : fait.

Deux fichiers écrits par le téléchargement du navigateur de test :

- `artifacts/ux-qualite-2026-09-27/downloads/jelly-1080.png` — signature PNG, 1080×1080, 274 487 octets, scène JELLY sans barre.
- `artifacts/ux-qualite-2026-09-27/downloads/jelly-2160.png` — signature PNG, 1215×2160, 468 039 octets, portrait de la même scène.

Jobs `tmp_38e1ddf4` puis `tmp_39c9aa98` (portrait relu après qu’une commande `sips` a abîmé la première copie). `npm run check` non relancé : aucun source de production n’a changé depuis `tmp_9af8c662`.
