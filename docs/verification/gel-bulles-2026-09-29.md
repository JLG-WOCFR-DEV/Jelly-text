# Gel et bulles

29 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Pas de commit. Les modifications locales déjà présentes sont conservées.

La page est servie par le Vite de cette session, `http://127.0.0.1:5273`. Portly `Jelly Text/dev` ne peut pas relancer le serveur : le zsh de démarrage reste bloqué dans `getcwd` avant toute commande. Pas de prise en charge Portly, qui couperait l’écoute puis relancerait ce zsh. Chrome headless, canal `chrome`, WebGPU, profil temporaire, jamais le profil utilisateur. Vue principale 1280×720. Vue téléphone 390×844, capture seulement.

## Matière retenue

L’ancien voile (couleur linéaire du parfum × 0,85, plus 0,15 vers le blanc) est retiré. `mascotGelColor` garde le parfum et le multiplie par 0,86, pour laisser un peu de marge au canal bleu. La peau isolée et le champ de fusion écrivent ce même pigment. Une lettre garde la couleur brute du parfum : son alpha reste 1, donc son poids de mascotte reste nul.

La peau et le poids de fusion partagent `MASCOT_GEL` : rugosité 0,1, vernis 0,24, rugosité de vernis 0,16, speculaire 0,8, gain d’environnement 1,35, épaisseur de cœur 1,42, épaisseur de bord 0,18. L’épaisseur suit `facing` à la puissance 1,15. Le bord inférieur (normale Y de −0,45 à 0,25, fois 1 − facing) réduit cette corde de 0,75 et éclaircit le pigment de 0,07. Les lumières du studio et le key / rim des lettres ne changent pas. `JELLY_FLAVORS.surface` ne change pas.

Les comptes de bulles restent 32 / 16 / 12 (haute qualité, 1 / 4 / 8 mascottes) et 12 / 8 / 6 en Éco. La profondeur va de −0,65 (fond) à 0,70 (devant). Le rayon au repos est `(0,00078 + hash² × 0,00125) × (0,8 + 0,5 × proximité)`. La couleur va d’un croissant sombre `(0,012, 0,028, 0,05)` à un cap clair `(2,5, 2,65, 2,8)`. Les sphères restent en découpe opaque (`alphaTest` 0,18, opacité `(1 − facing)²`). Pas de joues, de nez, de grain, ni de bulles en plus.

## Ce qui se voit

Gros plan sur `/scripts/review-mascot.html` : surface Lisse, un personnage, Bulles Production, yeux ouverts, 32 bulles. Mesure de la page : `{"surface":"smooth","count":1,"bubbles":32,"eye":"open","median":null,"p95":null,"samples":0,"buffers":77933740,"skinBytes":263292}`. La seule erreur de page est le favicon en 404.

`review-open.png` : le cœur est un bleu myrtille plus soutenu que le voile pâle du 26 septembre. Deux reflets larges laissent les yeux, les sourcils et la bouche lisibles. Le bord inférieur est plus clair. Les inclusions ont des tailles mélangées, un croissant sombre et un cap clair.

`review-profile.png` : la même lecture de profil. Les bulles se détachent mieux sur la tranche que dans la vue studio, où le personnage est petit.

Scène « Mascotte », en pause, 32 bulles, visage au repos, position `0, 0.032, 0` :

| Vue | Sol | Lecture |
|---|---|---|
| `mascot-wood.png` | Bois | Visage lisible, deux reflets, inclusions sombres |
| `mascot-mineral.png` | Minéral | Même gel, le grain de lames disparaît |
| `mascot-phone.png` | Bois, 390×844 | Le chrome laisse le personnage entier |

La profondeur se juge au gros plan. À distance de studio, le bleu reste clair parce que le personnage occupe peu de l’image. Bois et minéral ne changent pas la matière.

Scène « Fusion », Explorer, marche avant jusqu’à un lien. `live.json` : `bodyCount` 3, bulles 32, `tethers` 1, pause 0, visage `walk`, mascotte de `0.120, 0.032, 0.120` à `0.032, 0.028, 0.024`, yaw −2,385, `grounded` 1. Médiane et p95 16,7 ms sur 180 images. `fusion-contact.png` montre le contact de loin : le dataset prouve le lien, le cadrage ne permet pas de juger l’épaisseur du cou.

## Tests CPU

`verify-mascot` : le pack de la mascotte (fixture citron vert, pas myrtille) égale `mascotGelColor` à 1e-6, chaque canal est au moins 0,02 sous l’ancien voile, et la lettre garde le parfum brut. La peau et le champ concordent.

`verify-bubbles` : l’échelle de l’instance 0 égale `bubbleRadius` à 1e-6. Sur l’identifiant `spread`, la plus grande dépasse 1,6 fois la plus petite, la plus petite dépasse 0,0004 m, la plus grande reste sous `BLOB_RADIUS × 0,12`. Les sphères restent dans le SDF aux tailles 0,5 / 1 / 2, squash 0,55 / 1 / 1,4, et sur une cage cisaillée.

`npm run check` : exit 0, lancé dans ce shell (tests, `tsc --noEmit`, build Vite, `verify-dist`). `portly temp` ne dépasse pas `getcwd`, donc ce passage n’a pas d’identifiant de job Portly.

## Limites

Téléphone physique, lecteur d’écran, HTTPS avec le certificat auto-signé, et 30 images/s mesurées sur un appareil : non faits. La vue 390×844 est un viewport, pas un geste tactile. Ce n’est pas une certification.
