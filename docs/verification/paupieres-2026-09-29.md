# Paupières

29 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Pas de commit. Le rythme déjà en place est conservé : fermeture 75 ms, maintien fermé 40 ms, réouverture 155 ms. Ces durées sont dans la fourchette du brief (60–90, 20–50, 120–180). Elles ne sont pas une mesure de Softie.

La page est servie par le Vite de cette session, `http://127.0.0.1:5273`. Chrome headless, canal `chrome`, WebGPU, profil temporaire. Vue principale 1280×720. Vue 390×844, capture du gros plan seulement.

## Réglage retenu

`blinkWeight` ferme en smoothstep sur 75 ms, reste à 1 jusqu’à 115 ms, puis rouvre jusqu’à 270 ms. Le clignement multiplie `eyeOpen` après le lissage de l’expression, donc l’œil atteint 0. Une interruption reprend la pose courante : à 120 Hz, la bouche part vers l’effort sans sauter, et l’écart d’ouverture sur ce pas reste sous 0,15.

La pupille disparaît quand `eyeOpen` passe sous 0,22. Le contour fermé est l’arc `eyelidCurveY`, partagé par le visage 3D et la planche. Sourcils et bouche restent. Pas de joue.

`verify-expression` verrouille l’enveloppe (75 / 115 / 270 ms) et borne le pas d’ouverture par la pente de la fermeture, 20 par seconde, à 30, 60 et 120 Hz. `npm run check` : exit 0, lancé dans ce shell.

## Ce qui se voit

Gros plan `/scripts/review-mascot.html`, surface lisse, un personnage, 32 bulles. La page de revue expose maintenant « Clignement » à vitesse réelle et « Clignement lent », et la mesure `lid` (0 ouvert, 1 fermé).

| Vue | `lid` | Lecture |
|---|---|---|
| `review-open.png` | 0 | Yeux ouverts, pupilles, sourcils, sourire |
| `review-half.png` | 0,5 | Paupières à mi-course, pupilles encore là |
| `review-closed.png` | 1 | Deux arcs, plus de pupille, sourcils et bouche en place |
| `review-closed-profile.png` | 1 | De profil, le trait fermé reste un petit bord sur la silhouette |
| `review-closed-phone.png` | 1 | 390×844, le visage fermé tient dans le cadre |

Clignement lent, poids relevés avec les images : 0, 0,232, 0,569, 0,908, 1, puis 0,808, 0,611, 0,419, 0,217. La série monte puis redescend. `slow-4.png` est l’œil fermé. Le passage à vitesse réelle sur cette page a manqué les 40 ms de maintien (pics vus 0,644 puis 0,321) : une capture d’écran est plus lente que le maintien.

Dans le studio, scène Mascotte, la lecture a été reprise puis figée pendant le maintien. `simulationTime` 1,767 s, phase 2,7, instant du clignement 0,087 s (entre 0,075 et 0,115), pause 1, visage `rest`, 32 bulles. `studio-blink.png` montre les deux arcs fermés sur le bois.

L’export de cette pose figée : `studio-export.png`, PNG `89504e47`, 1080×1080, 219 527 octets, sans l’interface. Les arcs fermés y sont les mêmes.

## Fusion

Scène Fusion, Explorer, marche avant. `tethers` 1, `bodyCount` 3, visage `walk`, bulles 32, pause 0. Médiane 16,7 ms, p95 16,8 ms sur 180 images. La mascotte est en `0.045, 0.028, 0.040`, yaw −2,385. `fusion-contact.png` prouve le lien et le même gel ; à cette distance, et avec ce yaw, les paupières ne se jugent pas. Le visage reste le contrôleur yeux / bouche / sourcils.

## Limites

Téléphone physique et lecteur d’écran : non faits. La vue 390×844 est le gros plan de revue, pas un geste sur un appareil. Le cou de fusion n’a pas servi à juger les paupières. Ce n’est pas une certification.
