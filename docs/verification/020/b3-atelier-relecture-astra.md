# B3 · Preuve d’ouverture de l’atelier · Relecture Astra

Relecture de `codex/020-relecture-b3` à `36c9e14`, lot `bc392c2`, depuis `8013d48`. Après l’appui sur Action devant la halle, la recette attend le dialogue nommé et une commande de fabrication. Elle mesure ensuite le panneau sur la page de l’atelier. Le diff touche le parcours partagé, la [note de Sol](b3-relecture-codex.md) et le plan.

## Parcours ordinaires

Les deux projets TypeScript et **115/115 tests CPU** passent. Sur le serveur Astra 5275, `ergonomie` passe au premier essai avec 27 captures, GPU à 85 %. `village-ergonomie` passe au premier essai avec 10 captures, GPU à 73 %. Zéro erreur JavaScript ou de rendu recensée. Les deux séries d’images ont été regardées. Les captures natives montrent le titre « Atelier de la halle », le banc à fabriquer et les ingrédients disponibles. Les poches, le dialogue de Guimauve et « Aménager » passent également aux deux largeurs. [Ergonomie générale](../../../artifacts/020/astra/b3-atelier/ergonomie/1/review.json) et [ergonomie du village](../../../artifacts/020/astra/b3-atelier/village-ergonomie/1/review.json).

| Viewport | Atelier mesuré dans les deux parcours | Commandes |
| --- | --- | --- |
| 320 × 640 | 296 × 492 px, entre x = 12 et 308, bord inférieur à 628 px | Sept boutons mesurés, tous d’au moins 44 × 44 px. [Capture](../../../artifacts/020/astra/b3-atelier/ergonomie/1/village-atelier-320.jpg). |
| 390 × 844 | 366 × 559,95 px, entre x = 12 et 378, bord inférieur à 832 px | Sept boutons mesurés, tous d’au moins 44 × 44 px. [Capture](../../../artifacts/020/astra/b3-atelier/ergonomie/1/village-atelier-390.jpg). |

Le débordement horizontal du document est nul dans les quatre mesures.

## Témoins négatifs

Sur `8013d48`, deux passages acceptaient l’atelier de surface nulle avec zéro commande visible. Sur la révision livrée, à 390 px, le véritable panneau est présent dans le DOM avec ses six recettes. Le style `display: none` lui donne une surface de 0 × 0. Après « Aménager », le parcours attend « Atelier de la halle », expire au bout de 90 s et sort à 1, avant de valider la capture d’atelier. Le cliché d’échec montre la mascotte devant la halle. [Témoin antérieur](../../../artifacts/020/astra/suites-b3-correctif/atelier-masque/2/review.json), [observations du panneau masqué](../../../artifacts/020/astra/b3-atelier/rejeu-panneau/observations-astra.json) et [rapport rouge attendu](../../../artifacts/020/astra/b3-atelier/rejeu-panneau/review.json).

À 320 px, masquer seulement les six boutons « Fabriquer » laisse le panneau ouvert (296 × 226,19 px), son titre et le bouton « Fermer » visibles. À 390 px, la même exécution accepte l’atelier intact. À 320 px, elle expire après 90 s en attendant une commande de fabrication et sort à 1. L’image d’échec montre la consigne de choisir une recette au-dessus d’une liste vide. [Observation indépendante](../../../artifacts/020/astra/b3-atelier/rejeu-recettes/observations-astra.json), [rapport rouge attendu](../../../artifacts/020/astra/b3-atelier/rejeu-recettes/review.json) et [capture d’échec](../../../artifacts/020/astra/b3-atelier/rejeu-recettes/failure-page-1.jpg).

Deux premiers essais Astra sélectionnaient la largeur dans la page avant l’application du viewport mobile. Ils ont fini au code 0 sans exercer le masque. J’ai écarté ces essais et sélectionné la largeur à la création de la page Playwright. Les témoins retenus enregistrent séparément la géométrie réelle du dialogue et les commandes visibles.

## Avis favorable

Le P3 signalé sur `8013d48` est levé. Les deux parcours passent avec l’atelier utilisable. Les témoins reproduisent deux échecs distincts quand le panneau ou ses commandes disparaissent.

| Gravité | Constat sur ce correctif |
| --- | --- |
| P1 | Aucun relevé. |
| P2 | Aucun relevé. |
| P3 | Faux vert de l’atelier corrigé. Aucun nouveau défaut relevé. |

## Limites

Le premier passage village de Sol reste à **26/31**. `game-camera`, `world-bend`, `gamepad`, `seasons` et `village-items` ont échoué avec une fermeture de page, de contexte ou de navigateur. Les cinq passent ensuite isolément chez Sol. La cause des fermetures demeure inconnue. Astra a rejoué les deux parcours d’ergonomie ciblés. Cadence non mesurée. Pas de téléphone physique, de build de distribution ni de campagne village complète dans cette passe.
