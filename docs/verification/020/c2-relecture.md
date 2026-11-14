# C2 — poches en grille : note de relecture

Auteur : Codex, vague 2 du plan 020. Base : `opus/020-c3` (56efd24), avec C1 (`2a68115`, reprise de `e6ca6d4`) et les relectures (`8485559`, état `3ec86a4`) en dépendances explicites. Serveur Portly du worktree, port 5274. Lot livré, relecture Opus attendue.

## Comportement livré

Vingt cases en quatre rangées de cinq. Chaque case porte le portrait C1 de son objet, sa quantité, son usure s'il s'agit d'un outil ; les cases vides restent visitables. Choisir une case montre uniquement ses actions : tenir ou ranger l'outil, poser/relâcher/planter, offrir au voisin à portée, installer un meuble. `toolLeft` et `durability` donnent la valeur réelle de la jauge et son texte.

Flèches, Home et End parcourent la grille ; Entrée ou E rejoint les actions ; Tab reste dans le dialogue ; Échap ferme et rend le focus. Le doigt utilise les mêmes boutons à 320 px. La croix ou le stick de la manette parcourt le menu ; A, B et X conservent le chemin E/Échap/I du moteur. Les poches arrêtent la marche, sans modifier le pilote de la manette d'Opus.

Le don nomme le voisin. La session vérifie encore son identité et sa portée au moment du don ; l'objet et la quantité passent par la règle `offer`. Tenir passe par la règle C3, sans état d'outil parallèle dans l'interface.

## Fichiers et périmètre

`src/ui/pockets.ts` et CSS ; branchement dans `village.ts` et `village-session.ts` réservé à Codex ; une recette native `review-village-pockets.mjs`, une entrée du jeu village et les sélections de case ajoutées aux anciennes recettes qui accédaient directement à toutes les actions de toutes les piles.

Un seul fichier hors zone : `scripts/verify-architecture.mjs`, pour autoriser précisément le nouveau module d'interface du jeu et garder le refus de l'éditeur et de l'atelier de rendu C1. Aucun changement de sauvegarde ni de règle pure.

## Preuves

Premier passage ciblé rouge sur Espace : le pilote d'exploration annulait la touche avant le bouton, même si le panneau arrêtait déjà la marche à l'image suivante. Une sonde native réduite constate zéro clic/Espace contre un clic/Entrée et un dépôt réussi. La session suspend maintenant ses commandes d'exploration tant qu'un menu est ouvert, puis les rétablit selon le mode à sa fermeture. Aucun changement dans `input.ts` ou le pilote d'Opus. La même sonde voit aussi un double focus de case (`0`, puis `1`) à chaque flèche ; le repeint explicite laisse désormais le seul focus final (`1`). Sonde avant rouge, après verte ; rapports conservés sous `artifacts/020/c2/space-before` et `space-after`. La recette du lot vérifie Espace, l'absence de saut parasite à son retour au jeu et l'unique destination de focus.

- Types racine/paquets, **121/121 tests CPU**, build et `verify-dist` (198 actifs) : verts, rejoués après correction (`tmp_bb1676fc`, `artifacts/020/c2/cpu-fixed.log`).
- Recette clavier/manette/doigt 320 corrigée : verte en 16,9 s (`tmp_3f44dc02`), GPU 0 % au lancement, zéro erreur JS/rendu. Vingt cibles de 46,8 × 62 px au minimum à 320 px ; dépôt/reprise, lampe installée et don à Guimauve vérifiés dans la sauvegarde.
- **29/29 village au premier essai** après correction (`tmp_04133185`, 18 h 50–19 h 09 UTC). GPU du lanceur 44–81 %, des recettes enfants 0 % ; deux relevés distincts conservés. Aucune erreur JS ni WebGPU/shader/validation. Pas de reprise nécessaire dans ce passage ; le premier ciblé rouge reste documenté ci-dessus.
- Captures natives 1440, 390 et 320 px ouvertes, plus grille 320 et mobilier dans le passage complet. Relecteur de finition indépendant : **ship**, aucune correction matérielle (`artifacts/020/c2/finish-review.md`). Comparaison documentaire : extension locale, aucun changement global du système. Neuf avis de dérive par rapport à l’ancien DESIGN, conservés comme avis ; détecteur lancé une fois. Les captures Studio historiques et les fichiers de système restent inchangés.

La recette vérifie les noms accessibles et les quantités, les vingt cellules, l'ordre des flèches, la sortie des actions, l'usure 1/30, le dépôt puis la reprise, l'installation et le don au destinataire nommé. La vérification automatique ne remplace pas une session physique de VoiceOver ou une manette matérielle : ces essais restent non mesurés.

**Non relu par Opus.** Cadence de cette interface en jeu non mesurée. [Résumé des résultats](c2-resultats-codex.json) ; rapports et captures complets sous `artifacts/020/c2/`. Aucun push ni merge.
