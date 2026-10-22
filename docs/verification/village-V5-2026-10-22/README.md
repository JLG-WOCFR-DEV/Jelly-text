# V5 — Fabriquer et aménager

Seize objets, collisions `block` ou `post`, rotation d'apparence par quart de tour. L'atelier consomme les ingrédients seulement si la fabrication entière réussit. Installer ouvre un fantôme, commandes de grille au clavier et boutons au doigt, R, Entrée et Échap. La validation réserve les portes, berges, ponts, fontaine, solides et lettres. Une pose est une seule étape d'historique. Ranger rembourse ; les poches pleines redirigent le meuble vers le courrier.

Le registre de session réconcilie les poches avec annuler/refaire, sans mettre d'identifiants ou positions de scène dans la sauvegarde du village. Refaire un meuble offert entretemps est refusé atomiquement. Un village partagé adopte ses meubles sans exiger les poches du propriétaire précédent.

## Modèles

Source : `scripts/build-village-items.py` et `candy_kit.py`. Bibliothèque **149696 octets** (Draco, limite 716800), seize PNG **551591 octets**, source éditable `.blend` **181408 octets**. Total nouveaux actifs : **882695 octets**, dont **701287 octets** pour l'application. Tous les aperçus sont rendus par Cycles **CPU**, seize échantillons, quatre fils, 256 × 256. Le GLB est demandé au premier fantôme ou meuble installé ; géométries et matériaux partagés, propriétaire unique à la destruction. La lumière cuite existante n'est pas modifiée.

## Vérifications

`npm run check` vert via Portly, `check.log`. Fabrication et historique : **10 assertions**. Placement : **503 assertions**, 105 cellules libres, chaque porte et chaque pont protégés. Encodage de la rotation et du meuble validé sur CPU.

Chrome installé visible, `recette/` : fabrication du banc, fantôme tourné, pose, **un annuler puis refaire**, lien de **1565 caractères** ouvert et accepté dans un nouveau contexte sans sauvegarde du village, vrai saut et atterrissage sur le banc, rangement et remboursement. Captures et rapport sans erreur JavaScript. Le joueur est placé au départ du saut par Studio ; il ne prend pas une pose assise animée. Les premiers essais conservés ont identifié l'attente du brouillon de 650 ms et la confirmation normale d'ouverture du lien.

## Limites

Les collisions sont volontairement enveloppantes : l'arche n'a pas de trou physique, le petit pont est un souvenir à poser sur terre ferme. Pas de nouvelle physique. Les portraits apparaissent dans les poches ; leur présentation dans la boutique et la collection reste à compléter. Le passage de la marche continue au banc reste lié au blocage V1. Cadence indicative à trois en Équilibrée : p95 **18,7 ms**, médiane **16,6 ms**, pas une qualification Auto. Le budget de V2 reste ouvert.
