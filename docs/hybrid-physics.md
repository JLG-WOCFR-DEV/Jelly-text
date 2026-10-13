# Moteur hybride : fonctionnement, contrats et limites

Le moteur hybride simule une translation et une cage déformable par objet, puis une surface implicite commune. Depuis le cycle personnage du 25 septembre, une mascotte isolée utilise une surface paramétrique lisse suivant la même cage et le même profil SDF ; elle retrouve la surface commune en proximité ou en fusion. Les deux surfaces partagent désormais la teinte et le diamètre optique du gel ; la surface commune interpole le matériau de mascotte et affine ses intersections et normales, tout en conservant la grille de 5,4 mm. Une subdivision ×4 des triangles lisse ensuite les contours, avec allocation compacte et repli uniforme au facteur ×1 si le pool de sommets est insuffisant ; voir la [recette de subdivision](verification/subdivision-fusion-2026-09-25.md). Voir la [recette et ses limites](verification/personnage-softie-2026-09-25.md). Il s’agit d’un modèle artistique borné. La cage ne représente pas un maillage volumétrique du matériau : sa conservation de volume porte sur son enveloppe, pas sur le volume exact des traits typographiques.

## Répartition des responsabilités

- `JellyWorld` possède les corps, leurs réglages, les contacts, les cols, le temps fixe et leurs checkpoints.
- `HybridEngine` associe les identifiants du document aux identifiants physiques et possède la surface GPU.
- `PlayInput` possède les événements, le seuil de geste et l’identité du pointeur. Le runtime possède les transactions documentaires.
- L’interface utilise exclusivement `JellyApp`. Grok ne doit pas importer les classes ci-dessus.

## API physique disponible

```ts
world.configureDefaults(patch: Partial<WorldConfig>): void;
world.configure(patch: Partial<WorldConfig>, ids?: readonly number[]): void;
world.snapshot(): WorldSnapshot;
world.restore(snapshot: WorldSnapshot): void;
world.captureSnapshot(): WorldSnapshot;           // alias
world.restoreSnapshot(snapshot: WorldSnapshot): void; // alias
world.setFlavor(ids: readonly number[], flavor: FlavorName): void;
world.removeBodies(ids: readonly number[]): void;
world.beginGrab(id: number, hitX: number, hitY: number, hitZ: number): void;
world.endGrab(grab: GrabState | null): void;
world.cancelGrab(grab: GrabState | null): void;
world.bounce(ids?: readonly number[], strength?: number): void;
world.step(grab: GrabState | null, reduced: boolean, touch?: SurfaceTouch | null): void;
```

`step` sans `touch` suit le contrat précédent. Un `touch` pousse la cage au point donné, sans déplacer le centre. Le survol s’en sert pour pencher la gelée vers le pointeur ; un passage du pointeur approfondit cette penche, et au centre il pousse la surface dans le sens du geste. Un appui Malaxer encore sous le seuil de 3 px creuse. Le mouvement réduit ignore le survol et le passage, et garde l’appui.

`endGrab` borne la vitesse de relâchement (0,52 m/s, `vy` minimum −0,2) et allonge la cage au décollage si `vy > 0,08`. `cancelGrab` remet les vitesses à zéro et n’émet pas `release` : une annulation ne lance pas l’objet. `bounce` (Faire rebondir) ajoute une impulsion verticale et un squash, sans passer par une prise. Les événements `grab`, `release`, `impact` et `settled` sont exposés via `onBodyEvent` et `lastEvent` ; le visage les consomme par `grabbing`, `impactAge`, `vy` et le yaw. Après un impact hors prise, il passe à la joie (retour au calme) puis au repos. Le regard de marche suit la vitesse locale, pas l’axe monde.

`configureDefaults` modifie les prochaines insertions uniquement. `configure(patch, ids)` cible les corps indiqués. Sans `ids`, `configure` modifie les valeurs par défaut et les corps existants. Une liste vide ne cible aucun corps.

Les réglages `softness`, `adhesion`, `melt`, `preserveLetters` sont compris entre 0 et 1. `fusionMode` accepte `off`, `contact`, `slow`. `size` est un multiplicateur 0,25–3, `spacing` une distance 0–0,08 m, `thickness` un multiplicateur 0,3–3 et `roundness` un multiplicateur 0,2–2.

Un changement effectif de taille, épaisseur ou rondeur reconstruit la cage de repos et retire ses anciens cols. Une commande de matière qui transporte des valeurs de géométrie inchangées conserve la cage et les cols. Les changements documentaires nécessitant un redémarrage doivent être contrôlés par la façade.

## Cage XPBD

La cage possède huit coins. Leurs indices sont `xBit | (yBit << 1) | (zBit << 2)`. Les positions de repos sont les huit combinaisons `±halfX`, `±halfY`, `±halfZ` en mètres locaux.

Chaque pas de 1/240 s effectue une prédiction amortie puis six itérations de contraintes :

1. maintien compliant de la forme de repos ;
2. influence gaussienne du point attrapé ;
3. 28 contraintes de distance, incluant arêtes et diagonales ;
4. six contraintes de volume tétraédrique.

Les multiplicateurs XPBD sont accumulés pendant les itérations du pas. La compliance est divisée par `dt²`. La translation moyenne de la cage est retirée : le centre du corps possède la translation. Les déplacements sont limités à 55 % de chaque demi-axe. Une proposition non finie ou inversant un tétraèdre est rejetée.

Les vitesses et déformations continuent après le relâchement, puis la forme se détend. Le mode de mouvement réduit supprime les effets secondaires de squash et de naissance ; la déformation résultant d’un geste reste une interaction essentielle.

### Contrat `BodySample` CPU/GPU

Les anciens champs de saisie restent disponibles pour les fixtures et anciennes références. Les nouveaux champs sont :

```ts
cage?: {
  halfX: number;
  halfY: number;
  halfZ: number;
  displacements: readonly number[]; // 24 nombres, xyz par coin
};
geometry?: { size: number; thickness: number; roundness: number };
shapeBlend?: number; // largeur de l’union lissée, en mètres ; zéro = union dure
```

Après translation et inverse du squash, le point `p` est exprimé en mètres locaux. L’inverse de cage effectue trois itérations `q = p - interpolateDisplacement(q)`. L’interpolation est trilinéaire, avec chaque coordonnée normalisée `clamp(q / (2 * half) + 0.5, 0, 1)`.

Le point obtenu est divisé par `LETTER.height * geometry.size * max(0.04, scale * (1 - slurp * 0.88))`. L’extrusion et l’arrondi utilisent leurs multiplicateurs propres. Avec une cage, le décalage gaussien de l’ancien grab n’est pas appliqué une seconde fois.

Cette inversion est une approximation bornée. La valeur résultante décrit la surface, mais n’est pas une distance euclidienne exacte sous déformation forte.

## Contacts et fusion

La recherche de contacts tourne à 60 Hz de simulation. Une grille spatiale élimine les paires éloignées. Pour une paire proche, au maximum 80 points de référence par glyphe amorcent la recherche. Les points retenus sont projetés sur les SDF des lettres, puis affinés par quatre projections alternées. Le résultat est mis en cache tant que les transformations, la géométrie et les déplacements de cage restent identiques.

Les ancres sont stockées en coordonnées locales non déformées et transformées par la cage lors du rendu. Elles suivent les surfaces des traits ; elles ne relient pas les centres des O.

Le mode `off` maintient collisions et déformations, retire les cols et applique une union dure. Le mode `contact` demande un contact maintenu d’environ 25 ms, puis fait croître le col en 220 ms. Le mode `slow` attend 400 ms et utilise une croissance de 850 ms. Les transitions utilisent des secondes, indépendamment du taux d’affichage.

`preserveLetters` réduit le rayon des raccords et l’union lissée. Le réglage opposé autorise une fusion plus large. La continuité visuelle et la conservation des ouvertures sont vérifiées sur deux O. La recherche de contact reste une approximation par échantillonnage : elle n’est pas une détection continue exacte contre toute traversée rapide ou tout emboîtement complexe.

## Rupture et repos

Chaque col possède une croissance, un endommagement et une durée. Le rayon physique diminue avec l’étirement indépendamment du rayon affiché. L’endommagement dépend de l’étirement, de l’adhérence et de l’amincissement physique. La rupture est maintenue sur une durée avant retrait ; une hystérésis de 450–800 ms empêche la reconnexion immédiate.

`Tether.physicalRadius` est diagnostique. Le renderer utilise `Tether.radius` et l’union locale `Tether.blend`. Le test de rupture de référence retire le col de la paire de sa propre mesure : un pont visible ne prouve pas sa solidité physique.

Les corps endormis ne reçoivent plus d’oscillation permanente. Le squash, l’échelle, les vitesses et la cage convergent vers un état constant. Le contact avec le sol utilise les limites verticales réelles des capsules et points, y compris les accents, la cédille et l’arrondi. Les mouvements de cage vers le bas élargissent ce contact de manière conservatrice.

## Transactions et événements

Un clic inférieur à trois pixels sélectionne. Au-delà, le runtime ouvre d’abord la transaction et accepte le grab ; la sélection est envoyée ensuite. Cet ordre est obligatoire : une sélection déjà en file d’attente ferait refuser l’ouverture synchrone de la transaction. L’attente d’admission est liée à la génération du pointeur : relâcher puis recliquer le même objet n’autorise pas l’attente précédente à ouvrir une transaction orpheline.

`onGrabEnd(cancelled)` est appelé une seule fois, avec `input.grab` encore disponible. Le runtime restaure le checkpoint si `cancelled` est vrai. `pointercancel`, perte de capture, perte de focus de la fenêtre et Escape annulent. Une libération provenant d’un autre pointeur est ignorée. Escape ne réinitialise jamais toute la scène.

L’insertion de texte du chrome est un formulaire Ajouter → Texte : le mot entier est validé, collé ou composé nativement, puis envoyé en une commande `addText`. `consumeTextInput` reste le helper IME du champ dédié (tests) : il possède frappe, collage et composition, et vide le champ après flush. Le gestionnaire global possède uniquement les raccourcis de scène autorisés. Il inspecte la cible, le focus, les ancêtres éditables et le chemin composé de l’événement. Retour arrière n’agit sur la scène depuis le champ dédié que lorsque celui-ci est vide. Aucun filtre temporel ne supprime les lettres identiques.

Admission, locomotion, visage et rendu mascotte sont des modules séparés : `gestures.ts` (admission de transaction), `object-gestures.ts` (Déplacer / rebond), `explore.ts` (ZQSD, saut), `explore-session.ts` (récupération, suivi, enregistrement de marche), `graphics/expression.ts` + `graphics/mascot.ts` (visage), `graphics/bubbles.ts` + `mascot-present.ts` (un cadre : visage puis bulles).

## Checkpoints

Un checkpoint est une copie profonde sérialisable, avec version 1 : champs physiques des corps, cages et vitesses, liens, temporisations de contact et de rupture, configuration, curseur, identifiant suivant et temps de simulation. Il ne transporte aucune ressource Three.js ou WebGPU.

`BodySnapshot` contient les données de `JellyBody`, sans ses méthodes. La restauration recrée les prototypes physiques et copie les tableaux. Le cache de recherche des contacts est invalidé puis reconstruit. La façade valide les documents importés ; les checkpoints sont destinés à l’historique interne et ne constituent pas un format public d’import non fiable.

## Vérifications

Toutes les commandes passent par Portly selon `AGENTS.md`.

- `scripts/verify-physics.ts` : saisie répétée, sommeil stable, contacts de O, ouvertures préservées, rupture avec vrai col, hystérésis, fusion désactivée/lente, snapshots, annulation, volume de cage borné, détente, équivalence 30/60/120 Hz, accents et changements de matière conservant la cage, chutes, 30 lancers, événements grab/release/impact/settled, allongement au décollage.
- `scripts/verify-topology.ts` : reproduction initialement rouge du pont empêchant sa propre rupture, rayons visuels et linéarisation sRGB.
- `scripts/verify-input.ts` : écouteurs de production, contextes protégés, IME, collage, suppression, sélection, annulations et ordre transaction/sélection. Ce harnais DOM minimal complète une validation navigateur ; il ne prétend pas émuler le navigateur entier.
- `scripts/verify-bricks.ts` : résolution locale stable, régions anciennes/nouvelles invalidées, suppression, rejet de capacité sans mutation et étendue des cages.
- `verifyGpuField(renderer)` dans `src/diagnostics/gpu-checks.ts` : vérification explicite de 13 scènes et 186 points par scène sur le vrai GPU, avec lecture dédiée des distances/couleurs/absorptions, valeurs finies et frontières communes. Les erreurs et indisponibilités sont retournées ; aucun résultat GPU n’est inventé. Le moteur interactif ne dépend pas de cette lecture.

- `scripts/verify-bubbles.ts` : un seul nuage instancié, positions stables à l’intérieur (y compris squash), qualité Éco, auto qui suit le budget, cycle d’ajout/suppression sans fuite.
- `scripts/verify-services.ts` : `resolvedQuality` mappe Auto sur le budget adapté.

- `scripts/verify-explore.ts` : ZQSD/WASD, saut, récupération hors décor, enregistrement des changements de direction, cibles de rebond, mascotte explorée, un cadre présente visage puis bulles.
- `scripts/verify-ui-help.ts` : aide Obstacles (Bloc/Rampe) et erreurs récupérables.
- `scripts/verify-app.ts` : Myrtille et bois des nouvelles scènes, fichiers v1 sans `fusionMode`/`floor`/`quality`/`labProfile`, objet sans couleur refusé, obstacles persistés.

Les bulles internes sont un `InstancedMesh` unique. Leur nombre suit la qualité résolue : Éco les réduit, et les retire à huit mascottes. Les normales GPU utilisent un pas de 0,85 cellule ; l’épaisseur optique a un plancher pour éviter le scintillement des S. La rugosité augmente en rasant, le speculaire diminue.

Le cache optique est en RGB linéaire. Le champ CPU et le shader GPU utilisent les mêmes poids dérivés de l’union lissée et la même projection de couleur le long d’un col. Les tolérances du diagnostic sont de 3 µm pour la distance et 0,0002 pour les composantes optiques. Les normales discrètes du maillage et les normales par différences finies de la référence peuvent différer : elles ne font pas partie d’une promesse de parité exacte.
