# Fusion, sol minéral, petit jardin

28 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Pas de commit. Les modifications locales déjà présentes sont conservées.

Serveur réutilisé : Portly `Jelly Text/dev`, `http://127.0.0.1:5273`. Chrome headless, canal `chrome`, WebGPU, profil temporaire, jamais le profil utilisateur. Vue principale 1280×720. Vue téléphone 390×844, captures seulement. `npm run check` : Portly `tmp_bd5df4bc`, exit 0.

## F0 — ce qui échouait

La scène « Promenade · fusion » (mascotte réelle, mot JELLY, fusion Au contact, lecture) crée bien un lien. Au bout d’environ 2 s de marche avant, `dataset.tethers` passe à 1 puis 2. Ce n’est pas une pause : Explorer remet la simulation en lecture. `perchedAbove` reste faux sur un contact au sol.

Le lien n’était pas lisible. Deux causes :

1. Le contact mascotte–lettre autorisait un enfoncement d’environ un rayon (`mixSpan * 1.08`, puis `1.28` une fois lié). La mascotte traversait les lettres. Le cou restait dans le volume, ou s’étirait en un fil.
2. Les échantillons de contact d’une mascotte étaient ceux de la sphère simple, à l’intérieur de la goutte plus large. La peau visible entrait dans la lettre avant que la collision ne réponde.

Un O abordé par sa face fine s’arrêtait aussi parfois 4 mm trop loin si la marche était lâchée trop tôt. Tenir la touche finit par lier. Ce n’est pas la cause principale sur JELLY.

Le cache de contact sans `yaw` n’a pas été le chemin de cet échec : la position changeait pendant la marche.

Preuve avant correctif : `artifacts/fusion-promenade-2026-09-28/f0/`. La mascotte passe derrière JELLY alors que les liens existent.

## F1 — fusion

Le siège autorisé est le même pour toutes les paires : nul avant le lien, puis `fonte * (1 - préserver) * 0.012`. Deux mascottes restent séparées. L’appui perché et le saut sur une lettre ne créent pas de lien latéral.

Les graines de contact d’une mascotte sont posées sur la goutte (`MASCOT_DROP`), pas sur la sphère.

Scène « Fusion » dans Pour commencer : une mascotte, O et B, sol minéral, caméra de trois-quarts. Elle ne lance pas Explorer. La carte dit : « Approche le personnage sur le côté d’une lettre. »

Test qui échouait avant le correctif de passage : une marche de 5 s dans la face d’un O ou d’un B doit lier en moins de 2 s, garder le centre devant la face proche, montrer un cou d’au moins 6 mm, puis se séparer en reculant. Il passe après.

Chrome, scène Fusion, touche avant, 10 approches :

| # | Départ x,z | Lien | Traversée | Séparation |
|---|---|---|---|---|
| 1 | 0.120, 0.120 | 2510 ms | non | oui |
| 2 | 0.113, 0.115 | 1659 ms | non | oui |
| 3 | 0.138, 0.144 | 1423 ms | non | oui |
| 4 | 0.170, 0.180 | 1503 ms | non | oui |
| 5 | 0.200, 0.213 | 1499 ms | non | oui |
| 6 | 0.229, 0.243 | 1420 ms | non | oui |
| 7 | 0.260, 0.276 | 1501 ms | non | oui |
| 8 | 0.288, 0.307 | 1415 ms | non | oui |
| 9 | 0.317, 0.337 | 1417 ms | non | oui |
| 10 | 0.349, 0.371 | 1507 ms | non | oui |

10/10 lient et se séparent. Aucune traversée. Les départs 2 à 10 dérivent : la scène a été rechargée sans quitter Explorer, donc l’origine de la fixture n’a pas été reprise. Le geste reste le même. Images : `f1/side-before.png`, `side-contact.png`, `side-held.png`, `side-stretch.png`, `side-separated.png`. Le raccord avec le O est visible de côté, le visage reste sur la mascotte, le recul étire puis lâche.

Une passe Lente sur Promenade a lié à 2379 ms, contre environ 2 s en Au contact. L’attente moteur reste 400 ms en lent et 10 ms en contact ; le temps de marche domine la mesure navigateur.

## S1 — sol

Les nouvelles scènes (`createDefaultDocument`, donc aussi l’accueil) utilisent `plain`. Le libellé est « Minéral ». Couleur sRGB `#DADDD7` convertie en linéaire `(0.7011, 0.72306, 0.67954)`, rugosité 0.92, métal 0, vernis 0, variation de luminance ±1,5 % à basse fréquence. Le bois et la céramique restent disponibles. Un JSON sans `floor` devient encore `wood`. La scène témoin Mascotte reste bois.

Fond et brouillard `#E9ECE7`.

Même mascotte, même lumière, même cadrage : `s1/mascot-wood.png`, `s1/mascot-mineral.png`. Le grain de lames disparaît. Le bleu et les bulles restent le sujet.

## D1 — promenade

La rampe dessinée est le prisme dont le dessus est `heightOnSolid` (échelle `hx, hy, hz` sur un coin unité). Le rayon de sélection ignore le vide au-dessus de la pente. Le rebord bas ne repousse plus le marcheur comme si la boîte englobante était un mur : un test de marche monte, il échouait quand ce rebord renvoyait le corps.

Scène « Petit jardin » dans Pour commencer. Le convertisseur de fixtures transmet désormais `prop`. Cinq obstacles : rampe, deux paliers, deux bornes. Lettres O et B sur le côté. Sol minéral. Rayon sous 0,6 m.

Marche avant, Chrome, après le correctif du rebord : départ `(-0.300, 0.029, 0.020)`, puis `(-0.148, 0.028)`, `(-0.106, 0.045)`, sommet `(-0.021, 0.080)`, `grounded` reste 1, z reste 0.020. Images `d1/garden-low.png`, `garden-mid.png`, `garden-high.png`.

## Mesures

60 relevés, une fois par seconde, de la médiane et du p95 roulants (180 images) déjà exposés sur le canvas. 1280×720, même machine, simulation en lecture.

| Scène | Médiane des médianes | Médiane des p95 | p95 max |
|---|---|---|---|
| Petit jardin | 16,7 ms | 16,7 ms | 16,8 ms |
| Mascotte | 16,7 ms | 16,7 ms | 16,8 ms |

Pas de dégradation mesurable du p95. Pas d’horodatage GPU matériel.

Export PNG du jardin : `d1/garden-export.png`, 1080×1080, 145089 octets. Cette archive a été prise avant le dernier correctif du rebord et avant le second palier ; elle prouve l’export, pas la montée finale.

## Limites

Téléphone physique et lecteur d’écran non utilisés. Les vues 390×844 (`garden-phone.png`, `fusion-phone.png`) montrent le cadrage et le panneau, pas un geste complet. Le retour au départ d’Explorer peut reposer la pause enregistrée au début de la transaction ; ce n’est pas corrigé ici.
