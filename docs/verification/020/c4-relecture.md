# C4 — bulle de dialogue : note de relecture

Auteur : Codex. Branche `codex/020-c4`, partie de `opus/020-c3` (`56efd24`), avec C1, les relectures et C2 repris explicitement par cherry-pick. Portly du worktree sur 5274 ; aucun push ni merge.

`speak` ouvre maintenant une conversation distincte du panneau `show` : voisin, texte qui s'écrit et choix en dessous. Boutiques, courrier, choix des cadeaux et pose de meubles conservent leur panneau.

Le texte s'écrit par graphème. E, Entrée, Espace, A ou le bouton visible remplissent la phrase en cours sans activer un choix dans le même appui. Mouvement réduit donne toute la phrase immédiatement ; changer la préférence pendant la phrase l'achève aussi. Les aides techniques ont le texte complet, les lettres visuelles sont décoratives ; l'annonce de la session reste unique par réplique, sans annonce par caractère. Fermeture et remplacement annulent la boucle et l'écoute de préférence.

La bulle suit la position projetée du voisin, avec `y - worldBend.drop(z)` comme demandé dans la relecture B2. L'invite d'action prend la même correction. Le cadre et sa pointe sont bornés dans le viewport. Le texte a son propre défilement ; deux colonnes réservent les deux rangées de réponses à 320 px. Pendant l'écriture, le bouton de passage rapide occupe cette même place, sans ajouter une rangée. ResizeObserver conserve les dimensions ; le suivi n'interroge pas la taille de la bulle à chaque image.

Le focus initial reste sur la bulle et son texte. Tab et Maj+Tab rejoignent les boutons ; les flèches parcourent les réponses. Un passage rapide explicite place le focus sur la première réponse ; une fin automatique ou le mouvement réduit le laissent en place. Fermer rend le focus au déclencheur et réactive la marche selon le mode de jeu.

## Périmètre

`src/ui/conversation.ts`/CSS, `village.ts`, `village-session.ts`, recette dialogue et entrée précise de la garde d'architecture (unique fichier hors zone). Pas de changement du rendu B1/B2 ni des règles de voisinage. `conversationLine` est le point où la future voix C5 pourra suivre les graphèmes, sans dupliquer l'horloge du texte.

## Vérifications

Types ×2, **121 entrées CPU** (112 de `npm test`, une floor, une shapes et sept basin), build et `verify-dist` (198 assets) verts après la dernière correction ; journal complet `artifacts/020/c4/cpu-focus.log`, job `tmp_d3c6aea5` (38 s).

Recette dialogue native verte dans `artifacts/020/c4/targeted-3` (`tmp_f7afc19f`, 20 s Portly, GPU 0 %). Elle garde le parcours demande/récompense/courrier de la recette d'Opus ; l'approche Studio relit toujours la position mobile du voisin. La partie jeu marche réellement jusqu'à lui, sans déplacement par l'éditeur. Vérifiés : écriture partielle avec texte accessible déjà complet, E puis A sans réponse parasite, navigation gauche/droite, don et 60 pépites, courrier et recette persistés, changement de préférence en cours de phrase, phrase suivante immédiate, Tab/Maj+Tab et réponse au doigt à 320 px, quatre réponses intégralement visibles et pointe bornée. Les trois PNG natifs 1440×900, 390×844 et 320×740 ont été regardés.

Première ciblée **rouge**, conservée dans `artifacts/020/c4/targeted` : Maj+Tab depuis le conteneur atteignait l'avant-dernière réponse. L'indice initial absent est désormais traité explicitement ; ciblée corrigée verte dans `targeted-2`. L'inspection de ses captures a ensuite trouvé les réponses coupées par le défilement commun, même avec les assertions fonctionnelles vertes : disposition corrigée et assertion de visibilité ajoutée dans `targeted-3`. Aucun ancien contrôle de quête n'est retiré.

La relecture fraîche de finition a trouvé un contour de focus coupé par le défilement des choix : contour rentré, puis nouvelle ciblée et recaptures aux mêmes dimensions. Verdict **ship**, limité à ce correctif ; rapport et verdict dans `artifacts/020/c4/finish-review.md` et `finish-verdict.md`. La vérification documentaire conserve le système existant ; quatre avis de couleurs/tailles face à l'ancien DESIGN restent consultables sans réécriture des fichiers globaux. Le premier passage village a été arrêté pour appliquer ce correctif après trois recettes vertes ; ses preuves partielles restent dans `village-final/`.

**Passage complet corrigé : 29/29 vertes au premier essai de chaque recette**, `tmp_eaad7aca`, 1 160 s, dans `artifacts/020/c4/village-final-2/`. Zéro erreur JS et zéro erreur de rendu. GPU du lanceur 45–80 %, des recettes 0 % : les deux relevés sont conservés séparément. Aucun échec à rejouer dans ce passage. [Résultats consolidés](c4-resultats-codex.json).

Les mesures de cadence en jeu, la manette matérielle et l'essai du lecteur d'écran du système ne sont pas réalisés par cette recette. L'arbre d'accessibilité prouve le texte complet, pas sa vocalisation effective dans un lecteur donné.

Relecture Opus attendue.
