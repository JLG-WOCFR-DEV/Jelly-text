# F5 — Lumière de nuit cuite

Livré : une seconde carte de **662 490 octets**, 2048 × 2048, produite avec la carte de jour sur le même dépliage UV et un seul export GLB. Le GLB réexporté est identique à l’original ; les empreintes du modèle et de l’atlas sont liées aux échantillons dans `town-night-samples.json`.

Sources : ciel de lune bleu sombre, quatre sphères émissives aux globes du plan, vitrines « Shop window » chaudes, sphère rose temporaire à la statue. Les émetteurs temporaires sont retirés avant les sondes et l’export. `--with-night` et son alias `--night` recuisent toujours les deux cartes ensemble.

La carte de nuit n’est demandée qu’en ville, au premier `night > 0`. Au-dessus de 0,5, elle remplace celle de jour avec un gain croissant. Même matériau standard et une seule lecture de lightmap ; pas de shader ajouté. Le halo des lampadaires passe de 0,55 à 0,18, et la lumière ponctuelle de la statue de 0,14 à 0,04.

## Vérification

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/bake-town.py -- --samples 128 --size 2048 --with-night --cpu
node scripts/verify-town-bake.mjs
node scripts/review-town-night.mjs http://127.0.0.1:5284/ <sortie> <avant/review.json>
npm run check
```

Portly : cuisson CPU **207 s**, job `tmp_3d9acc9e`. `npm run check` vert, `tmp_708f8141`, 43 s (`check.log`). Vérification CPU des pixels WebP par Python/Pillow 11.3 préinstallé : **259 échantillons proches / 257 éloignés**, luminances linéaires **0,17119 / 0,04766**, rapport **3,59** (`pixels.json`). Taille, résolution, empreintes et toutes les assertions de cuisson de jour restent vérifiées.

Chrome installé visible, WebGPU : `avant/` et `valide/` comparent exactement les trois vues ensemble, place et lampadaire. La chaleur se lit sur les surfaces autour des sources ; le socle reçoit le rose de la statue. `rue/` ajoute une vue de façade près du quatrième lampadaire. Trois vues nocturnes partagent une seule requête d’image ; aucune image nocturne à la première visite de jour (le petit module d’URL de Vite en dev est distingué de l’image).

| Mascottes | p95 avant | p95 après | Écart |
| --- | ---: | ---: | ---: |
| 1 | 18,3 ms | 18,3 ms | 0,0 ms |
| 4 | 18,3 ms | 18,2 ms | −0,1 ms |

Même caméra, viewport 1280 × 860, Auto, 8 s de chauffe, trois fenêtres de 180 images par effectif. Médiane 16,7 ms. Aucune cuisson ni autre recette GPU en parallèle de ces fenêtres.

## Incident de cuisson et limites

La première cuisson Metal a quitté au code **139**, dans `MetalKernelPipeline::compile` / `MTLBinaryArchive ... SerializeToURL`, pendant la passe émissive. Trace et journal conservés (`metal-crash.txt`, `bake.log`). La scène complète, les dimensions et les 128 échantillons sont inchangés dans la reprise CPU ; seule la sélection du périphérique change. C’est un contournement d’un crash natif de cette installation, pas une correction revendiquée de Blender. Le test de pixels et les empreintes couvrent les actifs produits ; aucun test unitaire du dépôt ne pourrait verrouiller ce cache natif externe.

Portly a eu un délai dépassé pendant la cuisson CPU ; attente de 30 s, puis identification du même job et récupération de son code 0, sans seconde cuisson. Les sondes des gelées restent celles du jour ; la carte de nuit concerne le décor. Le passage d’une carte à l’autre est discret à `night = 0,5`. Mesures Mac uniquement, sans téléphone. Pas de nouveau poids à la première visite de jour au titre de l’image nocturne ; le poids final est remesuré en F8. Aucun fichier protégé modifié.
