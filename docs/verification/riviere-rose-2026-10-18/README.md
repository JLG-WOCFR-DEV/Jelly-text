# Rivière rose : diorama en sucre et eau qui coule — 18 octobre 2026

## Outils installés (avec l’accord du propriétaire)

- **uv 0.13.1** via Homebrew.
- **MCP for Blender 2.1.9** (PyPI `mcp-for-blender`, github.com/ahujasid/mcp-for-blender). Seuls l’add-on (installé et activé dans Blender 5.2) et la déclaration du serveur « blender » pour **Claude Code** (`~/.claude.json`, sauvegardé avant modification) et **Codex** (`codex mcp add`) ont été posés, avec `BLENDER_MCP_DISABLE_TELEMETRY=1`. Le `setup` automatique aurait aussi modifié Cursor, OpenCode, Antigravity et Claude Desktop : je ne l’ai pas lancé.
- **BlenderKit v3.21.3**, depuis la release GitHub de l’organisation officielle (`BlenderKit/Blendkit`, archive de 30,9 Mo), installée comme extension. La connexion au compte reste à faire par le propriétaire. Seuls les actifs CC0 peuvent entrer dans le dépôt.

Le serveur MCP n’est utilisable que dans une nouvelle session, avec Blender ouvert et « Start MCP Server » cliqué. Ce lot passe donc par des scripts Blender en mode headless, ce qui revient au même.

## Implémenté

- **`src/physics/candy-layout.ts`**, source unique des dimensions. `scripts/export-candy-layout.mjs` en écrit `assets/candy/layout.json` pour Blender ; l’option `--check` est lancée par `npm test`.
- **`scripts/build-candy.py`** construit d’abord les volumes, puis les détails :
  - le socle crème en deux berges aux coins arrondis, et le lit du canal ;
  - un pont de 8 planches identiques sur une arche, 2 rambardes en réglisse et 4 poteaux en sucre d’orge, dont les rayures hélicoïdales sont portées par le maillage torsadé ;
  - deux arbres (cône caramel et cinq volumes floconneux, avec un relief cuit dans la géométrie et du sheen) ;
  - trois bonbons gélifiés (une seule forme, deux matériaux, grain de sucre).
  
  Le résultat est exporté dans `src/assets/candy.glb` (8 meshes par matériau, environ 70 000 polygones) et `assets/candy/candy.blend`. L’option `--previews` rend 4 vues de contrôle.
- **Décor `candy`** (Décor → Rivière de bonbons) :
  - les berges sont des meubles sur lesquels on saute depuis l’eau ;
  - le tablier est fait de 4 rampes en arche (moins de 2 mm d’écart avec les planches), avec une épaisseur de 12 mm sous laquelle on passe ;
  - les rambardes commencent juste au-dessus du sommet de l’arche ;
  - poteaux, troncs et bonbons sont des obstacles.
- **Rivière** (`World.setRiver`, `wading`) : de l’eau jusqu’à 4,2 cm, qui freine la marche ; le courant de 5 cm/s entraîne la position selon la profondeur. Un corps qui patauge ne s’endort jamais.
- **Nouvelles possibilités de la physique** : rampes descendantes (`slope: -1`) et tabliers à vide dessous (`thickness`).
- **Rendu** (`src/graphics/candy-land.ts`) :
  - le modèle est chargé au premier affichage ;
  - l’eau rose porte deux trains d’ondes et des reflets, animés sur l’horloge de simulation (figés en pause et en mouvement réduit) ;
  - le sol est crème uni ;
  - l’ambiance est plus basse et les ombres plus marquées.
- **Scène « Rivière rose »** : le fantôme sur une berge, un bonbon mochi sur l’autre, un J dans l’eau.

## Vérifié dans le navigateur

`scripts/review-riviere.mjs`, Chrome avec WebGPU :

- `01-diorama` : le décor complet dans l’app.
- `02-dans-l-eau-rose` : en Incarner, le fantôme quitte la berge et patauge (pieds sur le lit, centre à 3,6 cm).
- `03-courant` : 2,5 s plus tard, il a dérivé d’environ 8 cm vers l’aval.

Aucune erreur JavaScript ni réseau. Les rendus Blender `blender-*.png` servent à l’autocritique : la version escalier des rayures a été corrigée.

## Testé sur CPU

`verify-candy` (14 assertions) : arche suivie à moins de 2 mm, berge, entrée dans l’eau sans flotter, dérive vers l’aval, sortie d’un bond, traversée du pont à sec jusqu’au sommet, passage sous le pont, autres sols sans diorama. Puis `export-candy-layout --check` et `npm run check`.

## Limites

- Le courant s’arrête au bord du socle : un corps entraîné jusqu’au bout sort du diorama, sur le sol.
- Pas de remous autour des corps dans l’eau rose (le bassin en a, la rivière pas encore).
- Pas de fibres réelles sur la barbe à papa : le relief et le sheen les suggèrent.
