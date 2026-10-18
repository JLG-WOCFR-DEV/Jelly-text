# Mini-ville agrandie, démo dans la ville, bouton Décor et heure de la journée — 18 octobre 2026

Demandes du propriétaire :
- la démo démarre dans la mini-ville ;
- un bouton « Décor » à côté d'« Incarner » ;
- le choix de l'heure de la journée ;
- un effet de lueur en subsurface scattering sur la fontaine la nuit ;
- une ville à l'échelle agrandie, aux proportions d'Animal Crossing.

## Ce qui change

- **Échelle**. `TOWN_SCALE = 1.8` dans `src/physics/town-layout.ts`. Le plan, le modèle Blender, la lightmap et les sondes restent en unités de plan. L'agrandissement se fait à la frontière :
  - `townSolids()` met à l'échelle les supports calculés sur le plan (`townPlanSolids()`) ;
  - `sceneWaters` met à l'échelle les biefs et le bassin ;
  - le groupe graphique `TownLand` est agrandi, et les ondes de l'eau sont calculées en coordonnées de plan ;
  - les bornes des sondes sont agrandies.

  Les maisons font désormais environ trois mascottes de haut, trop pour un saut. Leurs murs deviennent escaladables comme la tour : une mascotte collante grimpe puis marche jusqu'au faîte. La margelle de la fontaine est un anneau fermé, car à cette échelle la sonde de saut passait entre deux pierres. Le cadrage, l'étendue des ombres, le brouillard, le plan lointain de la caméra (16 m) et le recul de l'orbite suivent la ville. En mode Incarner, le rayon au-delà duquel une mascotte est ramenée à son départ dépend du décor : il était de 0,92 m et figeait toute mascotte située dans la moitié ouest de la ville.
- **Démo**. `createWelcomeDocument()` place le fantôme sur la place et le mot JELLY en arc devant la fontaine. Dans la ville, la caméra du document est conservée au démarrage, sans « Tout cadrer ». `?decor=salon` (ou un autre décor) ouvre une première visite ailleurs. Un brouillon existant garde la priorité.
- **Décor** (`src/ui/decor-popover.ts`). Un bouton à côté d'Incarner, aussi présent dans le menu Plus et seul accès à partir de 480 px. Il propose :
  - huit lieux ;
  - quatre moments (Matin 8 h, Midi 13 h, Soir 19 h, Nuit 23 h) ;
  - un réglage fin de l'heure par quarts d'heure : un geste forme une seule étape d'annulation, avec un aperçu en direct.
- **Heure** (`light.hour`, optionnelle et enregistrée). `src/graphics/daylight.ts` modifie l'aspect de studio de chaque décor :
  - teinte et gain du soleil, hauteur maximale et course du soleil ;
  - ciel et brouillard, lumière d'environnement et hémisphérique ;
  - gain de la lumière cuite ;
  - après le crépuscule, une lune.

  De 11 h à 16 h, et sans heure choisie, tout est neutre : les compositions existantes ne changent pas. Choisir l'heure ne transforme pas le préréglage de lumière en « Personnalisé ».
- **Nuit dans la ville**. Les vitrines s'allument, les globes des lampadaires brillent et un halo chaud se pose au sol. Surtout, la **statue du fantôme rayonne de l'intérieur** :
  - une lumière interne s'échappe là où le sucre est fin (bords, ourlet, oreilles), selon l'épaisseur déjà cuite par sommet ;
  - le cœur reste rose profond, avec une lente respiration ;
  - le halo de silhouette se réchauffe, et le bloom le diffuse ;
  - une lumière ponctuelle rose, sans ombre et éteinte de jour, éclaire la place.
- Les ombres de la ville sont plus marquées (0,9), pour que le soleil direct se lise malgré la lumière cuite et que les ombres du soir s'allongent.

## Vérifié

- `npm run check` est vert, avec trois tests nouveaux ou étendus :
  - `verify-daylight`, 122 assertions : neutralité de jour, nuit et lune, continuité au quart d'heure, commande `setLight`, enregistrement, scène d'accueil ;
  - `verify-town`, 385 assertions, à l'échelle réelle : les départs sont donnés en plan et les mesures reviennent en plan ;
  - `verify-challenges` et `verify-explore`, pour la ville agrandie et le rayon de retour.
- Recettes Chrome vertes :
  - `review-ville` : escalade d'un toit, deux ponts, fontaine, contre-jour, p95 de 18,3 ms avec 1 mascotte et de 18,7 ms avec 4 (`review-ville.json`) ;
  - `review-town-challenges` et `review-riviere` ;
  - les recettes historiques du salon, avec `?decor=salon` : `review-ergonomie` (barre tenue à 320 px), `review-play-first`, `review-salon-basin`, `review-chimere`, `review-duo-chimera`, `review-video-chimera`.
- Captures :
  - accueil (`01`), panneau Décor (`02`) ;
  - nuit sur la place (`03`), matin (`04`), soir et ses ombres longues (`05`), nuit en vue d'ensemble (`06`) ;
  - statue de nuit (`07`), changement de lieu (`08`), escalade d'un toit (`09`).

## Limites

- La lumière cuite correspond au soleil de l'après-midi. Le matin et le soir, elle est seulement atténuée, pas recuite pour chaque heure.
- Changer de décor garde la position des objets. Revenir dans la ville après un autre décor peut faire tomber une lettre dans la rivière. C'était déjà le cas avant ce lot.
- Mesures faites sur ce Mac, sans téléphone.
