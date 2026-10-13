# Malaxer — drag au pointeur de test

28 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Chrome headless, profil temporaire, 1280×800. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Aucun fichier de production modifié.

Portly `tmp_40e92492`, exit 0. Scène `JELLY`, six objets, lecture en cours. Outil Malaxer : `aria-pressed` vrai, canevas `dataset.tool` = `deform`.

Le pointeur a cherché un corps sur une grille. Onze appuis ont manqué. L’appui à 44 % de la largeur et 66 % de la hauteur du canevas a touché le corps `3`. Le glisser suivant, environ 140 px, a mis `dataset.grabbing` à `1`. Au relâchement, l’historique dit « Annuler : Malaxer la gelée ». La capture `artifacts/malaxer-drag-2026-09-28/01-drag.png` montre le J étiré. Annuler ramène l’historique à « Rien à annuler ».

Échap pendant un second glisser remet `grabbing` à `0`. L’historique affiche ensuite « Annuler : Modifier la scène », le libellé de repli d’une commande sans nom propre, pas « Malaxer la gelée ». Ce n’est pas une annulation vide.

## Hors de cette passe

30 images/s sur un téléphone. HTTPS avec le certificat auto-signé. Téléphone physique. Lecteur d’écran. Pas de certification.
