# Retour — suite UX — 27 septembre 2026

Trois lots sont en place sur `http://127.0.0.1:5273/`. `npm run check` se termine à 0 (Portly `tmp_e94a3362`). Le chunk Vite d’environ 1 226 kB reste un avertissement. Pas de commit, HEAD `573d358`.

## U1

Escape sur le menu des sections ferme le menu, garde la feuille Matière, et rend le focus au bouton Sections. Un second Escape ferme la feuille et revient à Réglages. Une prise en cours et Explorer, quand son bouton ou le canevas a le focus, gardent Escape. Texte non vide, capture vide et IME sont couverts par `verify-input.ts`.

## U2

La première visite montre trois indications — Ajouter, Déplacer, Malaxer — sans prendre le focus. La scène reste visible. Aide complète retrouve les gestes et les limites déjà écrits, dont l’absence de vidéo. Fermer mémorise la clé existante et, après une ouverture volontaire, rend le focus au bouton Aide.

## U3

Mascotte, Lettres et Matière ouvrent la galerie. Les tests de charge et le laboratoire sont repliés, pas retirés. Charger la mascotte sélectionne sa carte et affiche le visage ; Annuler retire cette sélection. À 390 px la page ne déborde pas.

## Captures

`artifacts/ux-suite-2026-09-27/` : menu avant et après Escape (`01` à `03`), accueil mobile et desktop (`04`, `05`), aide complète (`06`), scènes desktop, tests, mascotte chargée, feuille mobile (`07` à `10`).

## Fichiers touchés ici

`src/input.ts`, `src/ui/help.ts`, l’ouverture d’aide dans `src/ui/chrome.ts`, `src/ui/scene-picker.ts`, `src/style.css`, et les tests input, a11y, help, scènes, plus `getRootNode` dans le MiniDOM de test. Le diff antérieur de la barre, du shell et du chrome n’est pas de ce passage.

Détail : `docs/verification/ux-suite-2026-09-27.md`. État de reprise : `docs/grok/etat-ux-suite-2026-09-27.md`.

## Ensuite

Simplifier les réglages moteur avancés. Puis, plus tard, une validation tactile sur appareil et un audit d’accessibilité complet. Rien de cela n’est fait. Pas de mesure de parité avec d’autres applications.
