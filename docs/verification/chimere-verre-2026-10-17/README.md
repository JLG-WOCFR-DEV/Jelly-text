# Chimère et menus en verre liquide — 17 octobre 2026

## Implémenté

- **Chimère.** Dans `JellyWorld.updateLinks`, un lien mascotte–lettre (ou mascotte–goutte) dont les surfaces restent en contact (écart ≤ 3 mm), sans étirement ni main, accumule `link.adhered`. Après `GRAFT_SECONDS` (1,5 s), il devient une greffe : `link.graft` mémorise la position de la lettre dans le repère de la mascotte (lacet compris).
  - **Portée par la mascotte.** À chaque pas, la lettre greffée ne s'intègre plus seule : elle est replacée sur la mascotte, avec sa vitesse et sa rotation, sans passer sous le sol (`carryGraft`). Elle suit donc la marche, la course, le saut, le lancer et l'eau.
  - **Rendu.** Le col de fusion s'épaissit (préservation des lettres × 0,4) : on voit une seule surface.
  - **Arracher.** Tirer la lettre avec Toucher à plus de `GRAFT_TEAR` (3,5 cm) de sa place l'arrache (événement `tear`) ; un délai de 0,8 s évite qu'elle se recolle aussitôt.
  - **Ce qui ne greffe pas.** Une lettre traînée derrière au bout d'un col, deux lettres entre elles, deux mascottes entre elles, ou la fusion coupée.
  - **Réactions et défi.** Les événements `graft` (humeur « miam », son gulp) et `tear` sont émis. Un 7e défi s'ajoute, « Devenir une chimère », valable sur tous les sols.
  - **Déterminisme.** La greffe fait partie de l'instantané du monde : undo/redo et relecture la reproduisent à l'identique. Elle n'est pas écrite dans le document. Une composition rechargée refait la greffe si la lettre touche encore la mascotte.
- **Menus en verre liquide** (`src/style.css`, fin du fichier). La barre, les menus, Ajouter, le menu de couleurs, l'aide, le panneau Incarner, les bulles et les panneaux de réglages reçoivent :
  - une teinte claire `rgba(255,254,250,.76)`, ou `.88` pour les surfaces chargées de texte ;
  - un reflet radial et un dégradé, un flou `blur(20px) saturate(1.7)` ;
  - un liseré blanc et des ombres internes et externes.
  
  Les popovers s'ouvrent avec un rebond de gelée (`jello-in`, 0,42 s), et les boutons s'écrasent puis rebondissent à l'appui. La teinte devient opaque sans `backdrop-filter` ou avec `prefers-reduced-transparency`. En mouvement réduit, il n'y a aucune animation (règle globale existante).
- **Diagnostic** : `data-grafts` sur le canevas.

## Vérifié dans le navigateur

`scripts/review-chimere.mjs`, Chrome avec WebGPU :

- `01-barre-verre-accueil` : `backdrop-filter: blur(20px) saturate(1.7)`, texte `rgb(37,42,36)` sur la teinte.
- `02-ajouter-rebond` (pendant le rebond), `03-ajouter-verre`, `04-panneau-verre` : texte lisible sur le salon.
- `05-chimere` : J placé à 5,8 cm du fantôme (Studio → Position), lien puis greffe (`data-grafts=1`).
- `06-chimere-promenade` : ArrowLeft 1,6 s, le J greffé suit le fantôme.

Les recettes `review-ergonomie`, `review-play-first` et `review-salon-basin` repassent (carte des défis « 1 / 7 »).

## Testé sur CPU

`verify-chimera` (12 assertions : greffe unique en marchant dans un J, place gardée en tournant, saut commun, col dessiné, instantané rejoué à l'identique, petite traction sans effet, arrachage, lettres seules, fusion coupée, défi). Dans `verify-physics`, un contact bref se défait en reculant ; un contact long donne une chimère qui recule avec la mascotte. Puis `npm run check`.

## Suite du même jour

- **Une seule créature rigide.** La lettre greffée subit les poussées latérales des murs, des meubles et des obstacles (`updateSolidContacts`), et la mascotte est décalée du même vecteur ; sa vitesse vers l'obstacle est annulée. Test : un mur qui chevauche la lettre de 2 cm repousse la mascotte d'au moins 8 mm et la lettre garde sa place. Sans la correction, ce test échoue (0 mm).
- **Le visage reste visible.** Une lettre greffée à moins de 55° de l'axe du visage glisse en 0,4 s environ jusqu'à 72° sur le côté le plus proche, à la même distance (instantanément en mouvement réduit).
- **Greffe au repos.** Le critère de contact accepte aussi un col court (étirement ≤ 1,3) : posée contre le fantôme, la lettre restait soudée à quelques millimètres sans jamais compter comme collée. Une lettre traînée en reculant dépasse cet étirement et se détache toujours (`verify-physics`).

## Limites

- La lettre greffée ne se pose pas sur le dessus d'un meuble : seules ses faces latérales sont repoussées.
