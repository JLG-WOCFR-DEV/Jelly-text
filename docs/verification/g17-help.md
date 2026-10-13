# G17 — Aide

28 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Chrome headless, profil temporaire vide. Pas de commit.

L’accueil et la liste existaient déjà. Il manquait les trois réglages de matière réellement affichés, et Malaxer ne disait pas attraper puis relâcher.

## Texte

`src/ui/help.ts`. Malaxer : « Attrape avec l’outil main, étire en lecture, puis relâche. Échap annule. » Matière : « Dans Matière : Souplesse et Fonte. Adhérence s’y ajoute en Hybride. Elles suivent la sélection, sinon les prochaines formes. »

Adhérence n’est pas annoncée pour le laboratoire : le registre ne l’offre qu’en hybride. Pas de coupe, de police, de marbrure, ni d’export transparent présenté comme disponible. La ligne Laboratoire reste masquée quand ce moteur n’est pas annoncé.

## MiniDOM

`scripts/verify-ui-help.ts`, 39 assertions, Portly `tmp_f11c876a`, exit 0. L’accueil reste à trois lignes et ne prend pas le focus. La liste complète contient les trois noms et le geste attraper/relâcher.

## Navigateur

Portly `tmp_34d1b11f`, exit 0. Captures dans `artifacts/g17-help/`.

| Scénario | Observé |
| --- | --- |
| Première visite | Carte compacte, Ajouter, Déplacer, Malaxer. Liste complète cachée. Focus sur `BODY`. |
| Aide complète | Focus sur Fermer. Le texte contient Souplesse, Adhérence, Fonte et Attrape. |
| Panneau Matière | Les trois libellés sont ceux des curseurs affichés. |
| 390×844 | `clientWidth` et `scrollWidth` valent 390. Rouvrir ne déplace pas le focus vers Fermer : il reste sur Aide. |
| Bureau, fermer puis rouvrir | Mode complet, focus sur Fermer. |

`npm run check`, Portly `tmp_6065ded0`, exit 0. Chunk `dist/assets/index-Bb5IHl4n.js`, 1 228,57 kB. Avertissement de taille Vite connu.

## Hors de cette passe

Téléphone physique. Lecteur d’écran. Ce n’est pas une certification.
