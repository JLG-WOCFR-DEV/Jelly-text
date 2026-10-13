# État — suite UX — 27 septembre 2026

Les trois lots sont livrés dans le checkout `codex/grok-g10-a11y`, HEAD `573d358`. Pas de commit. Serveur `Jelly Text/dev`, `http://127.0.0.1:5273/`.

## U1 — Escape du menu mobile

Statut : fait.

`src/input.ts` laisse Escape à un menu `[role="menu"]` visible, sauf pendant une prise et sauf si Explorer a le focus sur le canevas ou sur `tool-explore`. Le menu existant ferme alors seulement le popup et rend le focus à « Sections des réglages ». Le second Escape ferme la feuille vers son initiateur.

Preuves : `scripts/verify-input.ts`, `scripts/verify-ui-a11y.ts` (48 assertions, PlayInput en capture + menu réel). Chrome `tmp_87f33568`, exit 0. Captures `artifacts/ux-suite-2026-09-27/01-menu-ouvert.png`, `02-apres-escape-menu.png`, `03-apres-second-escape.png`.

## U2 — accueil et aide

Statut : fait.

Premier usage : carte compacte non modale, Ajouter / Déplacer / Malaxer, sans prise de focus. « Aide complète » ouvre la liste existante. Fermer ou Escape mémorise `HELP_STORAGE_KEY`. Un stockage qui jette n’empêche pas d’afficher ni de fermer. L’ouverture volontaire depuis Aide rend le focus à ce bouton. Un `resize` est émis à chaque changement de taille pour le cadrage.

Preuves : `scripts/verify-ui-help.ts`, 36 assertions. Chrome `tmp_71f3bc0b`. Captures `04-accueil-mobile.png`, `05-accueil-desktop.png`, `06-aide-complete.png`.

## U3 — galerie Scènes

Statut : fait.

Pour commencer : Mascotte, Lettres, Matière. Autres scènes ensuite. Huit mascottes, dix lettres et GEL sont sous « Tests et laboratoire », replié. Aucune fixture retirée, aucun document de simulation modifié. Le chargement et Annuler suivent l’état de l’app.

Preuves : `scripts/verify-ui-scenes.ts`, 64 assertions. Même passage Chrome : Entrée ouvre les tests, la mascotte se charge et se sélectionne, Annuler retire la sélection. 390×844 sans débordement de page. Captures `07` à `10`.

## Vérification globale

Portly `tmp_e94a3362`, `npm run check`, exit 0. L’avertissement Vite sur le chunk d’environ 1 226 kB reste un avertissement. `tmp_394dbf75` avait échoué au `tsc` sur `.hidden` ; corrigé avant la reprise.

## Reprise

Rien n’est en cours. Prochain lot proposé, non commencé : simplifier les réglages moteur avancés.
