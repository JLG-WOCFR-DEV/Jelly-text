# 006 — Mettre la mascotte au niveau des apps de mascotte, puis la rendre unique

14 octobre 2026 · Statut : **V1 et V2 (P1, P2) faits, axes 1, 2 et 3 faits** ; recette [heros-humeur-2026-10-14](../docs/verification/heros-humeur-2026-10-14.md).

## Diagnostic rapide

Observé dans l’app (scènes Mascotte et Petite famille, Studio bleu, gros plan et cadrage normal).

| Ce qui est déjà au niveau | Ce qui manque face à Finch, Duolingo, Pou, Tamagotchi, Shimeji, Softie |
| --- | --- |
| Physique de gelée réelle : prise, étirement, rebond, empreintes, fusion | **Vie autonome** : au repos, le personnage était figé (corps endormi par la physique, regard quasi immobile) |
| Neuf expressions continues, clignement, somnolence, regard vers le pointeur | **Son** : aucun retour sonore, alors que c’est la moitié du « squishy » |
| Formes (goutte, mochi, nuage, lapin, étoile, fantôme), couleurs, recettes | **Relation** : pas d’humeur persistante, pas de mémoire, rien ne change d’une visite à l’autre |
| Explorer, export PNG/clip, studio | **Toucher localisé** : caresser, chatouiller, tapoter donnent la même réaction |
| Matière transmissive, bulles internes | **Mise en scène** : Studio bleu = mur gris + parquet ; le personnage paraît petit et la gelée grise, plus verre que bonbon |

## Lot V1 — vie au repos et lisibilité · fait

- **Respiration** ([mascot-breath.ts](../src/graphics/mascot-breath.ts)) : squash lent (±1,8 %, 3,4 s, inspiration plus longue) ancré sur la base, uniquement au repos, sans prise, marche, vol ni impact récent. Présentation seulement : physique, sélection et sauvegarde gardent le squash simulé. Peau, visage, bulles et ombre de contact lisent le même échantillon. Les mascottes fusionnées gardent la pose du champ partagé. Coupée en mouvement réduit, figée en pause (horloge de simulation).
- **Regard vivant** ([expression.ts](../src/graphics/expression.ts) `idleGaze`) : saccades déterministes, tenue 0,9–4,5 s, un tiers des regards revient vers la personne. Le sourcil du côté regardé se lève un peu. Remplace l’ancienne oscillation de ±0,08.
- **Yeux** : second reflet plus petit, opposé au premier ; même ajout sur la planche d’expressions.
- **Bulles** ([bubbles.ts](../src/graphics/bubbles.ts)) : disque entier (cœur clair, bord fin, liseré haut, point de reflet) au lieu d’un anneau creux à bord noir ; elles lisent comme des poches d’air.
- **Coût** : la peau réécrivait couleur et absorption à chaque variation d’épaisseur. Écritures directes, épaisseur tolérée à 0,5 %, couture sans allocation : 8 mascottes qui respirent 4,0 → 0,7 ms CPU/frame (Node, même machine). Une respiration seule ne relance ni caustiques ni carte d’ombre.
- **Tests** : `verify-mascot` couvre base ancrée, amplitude, coupures (prise, marche, vol, impact, lettre, mouvement réduit, fusion) et regards. `npm run test` et `tsc` verts.
- **Non vérifié** : cadence GPU réelle (panneau navigateur masqué pendant la recette), mobile.

## Fait le 14 octobre

- **Anticipation** : tassement de 0,13 s et visage d’effort avant « Faire rebondir » ; Explorer garde un saut instantané.
- **Sons de gelée** ([jelly-sound.ts](../src/jelly-sound.ts)) : prise, relâchement, tassement, décollage, atterrissage, ronronnement, rire ; interrupteur dans le panneau Mascotte.
- **Toucher** : Boop, Câlin, chatouille.
- **Scène héros** et **gel** : salon, cadrage selon le contenu, lueur du bord bas, bulles lisibles sur fond clair.
- **Axes 2 et 3** : l’humeur change la matière et les bulles ([mascot-mood.ts](../src/graphics/mascot-mood.ts)).
- **Axe 1** : elle mange les mots ([eaten-letters.ts](../src/graphics/eaten-letters.ts), commande `swallowLetter`).

## Lot V2 — mise à niveau « app de mascotte »

| Priorité | Travail | Pourquoi |
| --- | --- | --- |
| P1 | **Anticipation** : petit tassement de 100–140 ms avant Rebondir et avant un saut d’Explorer | Principe d’animation n° 1 des mascottes ; aujourd’hui l’impulsion part sans préparation |
| P1 | **Sons de gelée** (Web Audio, synthèse, sans fichier) : squish à la prise, « bloup » à l’impact dont la hauteur dépend de la taille et de la vitesse, petit babil à la joie. Coupé par défaut si le système demande moins de mouvement, bouton muet dans la barre | C’est l’écart le plus visible avec Pou, Talking Tom, Duolingo |
| P1 | **Toucher par zone** : caresse lente sur le haut → yeux plissés, ronronnement du gel ; tapotement rapide → rire et bulles ; pincer le bas → surprise | Le geste devient une relation, pas un outil |
| P2 | **Scène héros** : fond dégradé chaud ou coussin dans le salon, cadrage serré par défaut sur une mascotte seule, ombre de contact plus douce | Les apps de mascotte présentent le personnage comme un héros |
| P2 | **Gel « bonbon »** : cœur plus saturé, lueur de sous-surface au bord bas, moins de transmission du décor gris (à recetter avec la grille derrière le corps, cf. plan 004 lot 3) | La matière lit aujourd’hui comme du verre bleu-gris |
| P2 | **Bouches** : ω contente, o surprise ronde, bouche ondulée gênée ; joie avec yeux ^ ^ | Lecture des émotions en petit |
| P3 | **Humeur persistante et retour** : humeur douce stockée localement, accueil différent après une absence, somnolence le soir | La relation se construit dans le temps |

## Axes d’originalité — ce que seul Jelly Text peut faire

1. **Elle mange les mots.** Une lettre déposée sur la mascotte est avalée (le `slurp` existe) et reste visible à l’intérieur comme une inclusion, à travers le gel. Son humeur ou sa teinte dépend de ce qu’elle a mangé. Un Tamagotchi typographique.
2. **L’humeur change la matière, pas les accessoires.** Joie → gelée rebondissante et claire ; fatigue → sirop qui s’affaisse ; vexée → bonbon dur ; peur → tremblote à haute fréquence. Les quatre recettes physiques existent déjà ; le brief exclut les accessoires, la matière devient le costume.
3. **Bulles émotionnelles.** Les bulles montent quand elle rit (effervescence), se figent quand elle a peur, une grosse bulle remonte pour un hoquet. Les bulles sont déjà instanciées et suivent la cage.
4. **Elle lit ce que tu écris.** Elle regarde la lettre en cours de saisie, se penche vers le mot ajouté, réagit à quelques mots (« bonjour », « dodo », son prénom). Un éditeur de texte habité.
5. **Une voix faite de gelée.** Hauteur selon la taille, timbre selon la recette (bonbon sec, slime visqueux), babil syllabique tiré du texte de la scène.
6. **Câlin et division.** Deux mascottes qui se serrent fusionnent brièvement puis se séparent ; une goutte assez grosse peut se diviser en deux petites (mitose). Aucune autre app de mascotte ne peut faire ça avec une vraie fusion de champ.
7. **Sa lumière au sol.** La caustique sous la mascotte pulse avec sa respiration et se colore avec son humeur : une signature visuelle propre à la gelée transmissive.

Ordre conseillé : V2 P1 (anticipation, son, toucher par zone), puis un seul axe d’originalité poussé à fond. Les axes 1 et 2 sont les plus singuliers et réutilisent le plus de code existant.
