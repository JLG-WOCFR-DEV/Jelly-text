# Personnage — recette du 25 septembre 2026

**Suite :** les contours de fusion ont ensuite été subdivisés ; voir la [recette de subdivision](subdivision-fusion-2026-09-25.md), qui actualise la limite de tessellation décrite ci-dessous.

Le cycle personnage est implémenté : goutte plus ronde, surface lisse hors fusion, gel et bulles internes, yeux/bouche/sourcils uniquement, transitions continues. Three reste sur **0.185.1**, désormais épinglé. Les changements déjà présents dans le workspace ont été conservés.

## Ce qui a changé

- `mascot-profile.ts` partage toujours sa forme entre champ CPU, WGSL, picking, visage et bulles. Le taper est continu à l’équateur ; la base est élargie et la pointe adoucie.
- `MascotSurfaces` produit une peau paramétrique de 64 × 48 segments pour les personnages isolés. Elle suit exactement la convention de cage, taille, compression et rotation du visage. Les normales sont raccordées aux pôles et à la couture. Les lettres gardent leur maillage GPU à 5,4 mm.
- La passe de caustiques inclut ces surfaces par le matériau de remplacement de la scène, sur la couche dédiée. Une mascotte proche d’un autre corps ou reliée par un col retrouve le maillage commun afin de préserver la fusion existante.
- Le matériau propre au personnage réduit la rugosité, renforce les grands reflets et adapte l’épaisseur optique à la taille, à la compression et à l’angle. Il conserve l’absorption de sa couleur. L’environnement et le matériau des lettres restent inchangés.
- Les inclusions entrent dans la capture de transmission : contours opaques découpés avec variation claire/sombre, puis réfractés par le gel. C’est une approximation d’inclusions d’air, pas une simulation multi-interface de l’indice optique. La distribution a une vraie dispersion déterministe en profondeur ; les bulles suivent la cage sans dérive.
- Densité retenue : 32 pour 1–3 mascottes, 16 chacune à partir de 4, 12 à partir de 8 ; Éco : 12/8/6. Les essais 6/16/32/64 sont conservés. 32 remplit mieux le bas et les côtés que 16 ; 64 surcharge les reflets. Les bulles statiques restent en mouvement réduit.
- Plus de joues dans la pose, les meshes ou la planche UI. Deux sourcils fins, deux yeux et une seule bouche. La bouche s’ouvre réellement ; les pupilles/reflets se résorbent pendant la fermeture.
- Le clignement est appliqué une seule fois après l’interpolation d’expression : fermeture 75 ms, maintien 40 ms, ouverture 155 ms. Ces durées sont notre réglage artistique, pas une mesure de Softie. La géométrie se transforme en arcs fermés.
- L’effort dépend de l’étirement, le décollage de la vitesse verticale et l’impact de la compression. Le mouvement réduit garde ces informations mais retire le clignement et le mouvement autonomes. Le solveur physique reste inchangé.

## Vérifications

`npm run check` via Portly, tâche **tmp_e62641e6** : tests, TypeScript, build et contrôle de `dist` réussis. Le build conserve l’avertissement préexistant de gros bundle (environ 1,214 Mo, 351 Ko gzip).

Régressions ajoutées : fermeture complète à 30/60/120 Hz ; interruption sans saut ; absence de joue ; expressions d’impact liées à la compression ; surface et normales cohérentes avec la SDF à tailles .5/1/2, squash .55/1/1.4 et rotation ; retour vers le maillage commun en proximité puis vers la surface lisse après séparation ; trente cycles de vraie prise/relâchement traversant `grab`, `lift`, `impact`, `joy` ; enveloppe entière des bulles dans le corps déformé.

Recette visuelle : face, trois-quarts, profil, ouvert/mi-clos/fermé, clignement ralenti avec compression, tailles .5/1/2, grille réfractée, sol bois, 1/4/8 personnages et Éco. Les captures Softie comprennent repos, réaction à une pression et relâchement après glisser. Elles documentent l’allure du mouvement, sans précision suffisante pour mesurer chaque phase du clignement. B/8 et l’accueil JELLY restent visibles ; les tests CPU vérifient aussi les contreformes O/B/8.

Geste navigateur réel : prise sur la nouvelle surface, glisser, relâchement, impact et Annuler ; entrée d’historique « Malaxer la gelée », transaction terminée, zéro erreur console. Capture `grab-release-app.png`.

Export réel : PNG 1080 × 1080 inspecté ; clip de 968 ms relu dans l’app ; ZIP de **31 PNG, 1080 × 709, 30 i/s**, 4 838 238 octets, manifeste et CRC vérifiés. 30 images distinctes sur 31. L’archive est une séquence PNG, pas une vidéo MP4.

## Mesures locales

Page de recette `scripts/review-mascot.html`, servie par le même serveur Portly. Viewport 1280 × 720. Chaque mesure retient 240 frames après échauffement, avec compression synthétique. Cette page utilise les composants de rendu de production mais **sans le solveur physique ni les caustiques**. La comparaison « grille » reconstruit le chemin 5,4 mm avec le profil et les bulles actuels ; elle n’est pas une mesure de l’application entière avant modification.

| Cas | Bulles totales | Médiane | p95 | Buffers applicatifs |
| --- | ---: | ---: | ---: | ---: |
| 1 mascotte, grille 5,4 mm | 32 | 16,7 ms | 17,5 ms | 77 670 448 octets |
| 1 mascotte, surface lisse | 32 | 16,7 ms | 17,3 ms | 77 933 740 octets |
| 4 mascottes, surface lisse | 64 | 16,7 ms | 17,5 ms | 78 723 616 octets |
| 8 mascottes, surface lisse | 96 | 16,7 ms | 17,3 ms | 79 776 784 octets |
| 8 mascottes, Éco | 48 | 16,7 ms | 17,5 ms | 79 776 784 octets |

Ce faible écart de cadence ne démontre pas un gain de vitesse. La peau ajoute environ **263 Ko par personnage** après préparation du rendu ; les buffers du moteur GPU restent réservés pour permettre l’ajout de lettres. Ce n’est pas la mémoire GPU totale.

Le test de planification conservateur d’une mascotte déformée demande 120 briques à 5,4 mm et dépasse le plafond de 384 à 2,7 mm. La résolution globale n’a donc pas été abaissée.

Dans l’app complète à huit mascottes, 96 bulles, zéro brique active et caustiques 1024 ont été observés. La médiane est de 16,7 ms ; le p95 varie selon l’activité des autres onglets. L’échantillon brut est conservé séparément et ne remplace pas un benchmark contrôlé. Aucun résultat mobile n’est revendiqué.

## Artifacts et reproduction

Tous les artefacts de cette session sont dans `artifacts/audit-2026-09-25/` (répertoire ignoré par Git) :

- `05-mascotte.png` : ancien rendu photographié avant intervention.
- `mascot-export.png` : PNG du nouveau rendu sur bois.
- `eyes-half.png`, `eyes-closed.png`, `slow-blink-*.png` : transition des paupières.
- `gel-grid.png`, `view-threequarter.png`, `view-profile.png`, `size-*.png`.
- `bubbles-6.png`, `bubbles-16.png`, `bubbles-32.png`, `bubbles-64.png`.
- `mascot-metrics.json`, `app-eight-metrics.json`, `app-eight.png`.
- `mascot-clip.json`, `mascot-animation.zip`, `export-frame-*.png`.
- `softie-poke-*.png`, `softie-release-*.png` : références dynamiques.

Pour reproduire : réutiliser le serveur Portly Jelly Text/dev ; ouvrir `/scripts/review-mascot.html`. Les contrôles de cette page de développement permettent de comparer surface, densité, taille, angle, fermeture et compression. Elle n’est pas incluse dans `dist`.

## Limites conservées

La **fusion** garde une grille de 5,4 mm. Le complément ci-dessous corrige le saut de matière et affine les normales, mais la silhouette fusionnée reste plus polygonale que la peau isolée à fort grossissement. Les inclusions sont une approximation de rendu ; le benchmark mobile et la physique volumétrique ne sont pas qualifiés par cette livraison. La comparaison de performance complète avant/après n’a pas été enregistrée avant les premières modifications : seules les mesures explicitement décrites ci-dessus sont disponibles.


## Complément : continuité du gel en fusion

Le 25 septembre, après le premier cycle, la proximité d’un voisin provoquait une rupture très visible : tint, épaisseur optique, rugosité et intensité des reflets changeaient tous avec le maillage. La scène de recette `scripts/review-fusion.html` reproduit la bascule et le contact réel, avec deux mascottes ou une mascotte et la lettre B.

Corrections livrées :

- Teinte éclaircie et diamètre optique communs aux deux surfaces ; leur égalité est testée à tailles 0,5 / 1 / 2 et sous compression.
- Influence de mascotte interpolée avec les mêmes poids que l’union SDF, y compris le long des ponts. La rugosité, le vernis, le spéculaire et le gain d’environnement suivent cette influence sans changer le réglage des lettres éloignées. Le canal libre de couleur transporte le poids : aucun nouveau buffer GPU.
- Quatre raffinements bornés des intersections sur les arêtes de la grille ; normales évaluées directement sur le champ près des mascottes. La résolution et la capacité du maillage restent inchangées. Pas de superposition de deux peaux transparentes.
- Les ponts entre d’autres objets qui croisent une mascotte la font rejoindre l’union. Les bornes des ponts partagent le même calcul entre routage et allocation des briques.

Validation : `npm run check`, job Portly `tmp_47d3e135`, réussi (tests, TypeScript, build, URLs des assets). WebGPU réel : rapprochement/séparation et compression, fusion entre deux couleurs, fusion avec B, tailles 0,5 et 2, mode Éco. Aucun débordement de sommets observé. Les erreurs temporaires de la première version de la recette ont été corrigées avant les captures finales. L’application complète charge aussi les lettres et la scène Promenade sans erreur console.

| Recette (240 intervalles de trame) | Médiane | p95 | Briques au relevé |
| --- | ---: | ---: | ---: |
| Deux mascottes, allers-retours + compression, taille 1 | 16,7 ms | 17,6 ms | 72 |
| Même animation, taille 0,5 | 16,7 ms | 17,5 ms | 24 |
| Contact statique, taille 2 | 16,7 ms | 17,2 ms | 360 |
| Allers-retours, Éco, taille 1 | 16,7 ms | 17,7 ms | 96 |

Le pool de fusion reste à **77 670 448 octets**, comme avant la correction. Ces intervalles de trame viennent de la recette locale, sans caustiques ni solveur physique ; ils ne constituent pas une mesure du temps GPU ni un benchmark mobile. À taille 2, le cas testé approche le plafond de 384 briques : les fortes déformations peuvent toujours atteindre la limite existante.

Preuves locales dans `artifacts/audit-2026-09-25/` : `fusion-before-isolated.png`, `fusion-before-near.png`, `fusion-after-near.png`, `fusion-after-contact.png`, `fusion-letter.png`, `fusion-half-size.png`, `fusion-double-size.png`, `fusion-metrics.json`. La différence résiduelle de tessellation au changement de surface reste visible à fort zoom ; un maillage adaptatif serait un chantier ultérieur.
