# F7 — Lumière cuite et nuit de la Rivière rose

Livré. `bake-decor.py --decor town|candy` partage le dépliage, les passes ciel et rebond du soleil, la passe nocturne et l’export Draco. `bake-town.py` reste une entrée compatible qui choisit la ville par défaut. Les passes et les sondes de la ville conservent leur algorithme ; ses actifs ne sont pas recuits dans ce lot.

La rivière reçoit deux atlas 2048 × 2048, sur le même `TEXCOORD_1`. Les quatre poteaux portent des globes chauds la nuit ; leurs émetteurs temporaires sont présents pendant la cuisson, puis retirés de l’export. Le ciel nocturne et le gain **2 × 1,1** suivent la ville. Le modèle, la carte de jour et celle de nuit se chargent à la demande ; la carte de nuit attend le premier `night > 0`. Les globes n’ajoutent aucune lumière ponctuelle ni halo au sol.

## Reproduction

Commandes exécutées dans ce worktree par `portly temp`, puis `portly wait` :

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/bake-decor.py -- --decor candy --samples 128 --size 2048 --with-night --cpu
node scripts/verify-candy-bake.mjs
npm run check
node scripts/review-candy-night.mjs http://127.0.0.1:5284/ <sortie>
node scripts/review-riviere.mjs http://127.0.0.1:5284/ <sortie>
```

Cuisson `tmp_362c1773` : **267 s**, dont ciel 56 s, rebond 76 s et nuit 123 s. CPU choisi à cause du crash Metal constaté en F5. Même résolution et 128 échantillons. `bake.log` conserve le journal.

| Actif | Octets | Limite vérifiée |
| --- | ---: | ---: |
| GLB avec UV de lumière | 395 284 | 1 200 000, huit meshes conservés |
| Carte de jour | 477 580 | 1 000 000 |
| Carte de nuit | 262 102 | 1 000 000 |

Les empreintes lient le GLB, l’atlas nocturne et les points de contrôle. Décodage CPU du vrai WebP par Pillow : **260 points proches / 263 éloignés**, luminance linéaire **0,008775 / 0,007228**, rapport **1,214**. Les seuils de distance suivent l’échelle de ce petit décor : moins de 6 cm / plus de 18 cm. Les seuils de la ville et toutes ses assertions restent identiques.

## Vérification Chrome et CPU

Qualification `tmp_091fe383`, **82 s** : `npm run check` vert (`check.log`), cinq nouvelles assertions sur les globes, le chargement inactif et la libération unique des ressources partagées, vérification des UV/poids/empreintes/pixels, puis deux recettes Chrome installé visible, WebGPU.

`visuel/` montre la rivière et le pont de jour et de nuit. Aucune image Candy à la première visite de ville ; une carte de jour à la première rivière, une carte nocturne à la première nuit, puis réemploi après retour de décor. Les quatre globes sont visibles la nuit et cachés de jour. Aucune erreur JavaScript. Le parcours historique `riviere/` reste vert : la mascotte entre dans l’eau et le courant la déplace de **7,3 cm**. Cadence indicative du contrôle visuel : **p95 18,1 ms**, médiane 16,7 ms, fenêtre de 2 s en pause sans personnage ; ce chiffre n’est pas un banc de charge.

Les prévisualisations Blender de `build-candy.py --previews` écrivent désormais dans un dossier temporaire unique ; `--out <dossier>` est nécessaire pour choisir une destination historique. Aucun test existant n’est affaibli.

## Limites

La rivière n’a pas de sondes locales de réflexion pour les gelées ; les sondes de ville restent réservées à la ville. Comme en F5, la bascule d’atlas est discrète à `night = 0,5`. La lumière cuite est statique. Aucune mesure sur téléphone physique, aucun fichier protégé modifié. Le nouveau modèle conserve sa géométrie et son plan physique ; seuls les UV et leur compression changent.
