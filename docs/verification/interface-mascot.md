# Barre supérieure, manipulation et mascotte

Vérifié le 13 septembre 2026, sur le serveur Portly `Jelly Text/dev`.

## Livraison

- Barre centrée en haut : annuler, rétablir, déplacer, malaxer, cadrer, pause, aide, réglages.
- Panneau Ajouter : insertion explicite d’un texte complet, d’une goutte ou d’une mascotte. La couleur se règle dans Matière, le reset dans Studio.
- Déplacer conserve la forme de l’objet, fonctionne en pause et regroupe tout le geste dans une transaction d’historique. Malaxer conserve l’interaction physique existante pendant la lecture.
- Mascotte à volume unique en goutte, visage (paupières, pupilles, regard, bouche, joues) interpolé par un contrôleur avant projection sur la cage. Identité conservée dans les scènes, duplications, annulations et commandes enregistrées. Clignements et bulles désactivés avec la réduction des animations du système.
- Petites bulles internes instanciées, positions stables, déformées avec la cage ; qualité éco en réduit le nombre.
- Reflets de studio précalculés, couche de surface plus brillante. Provenance dans `THIRD_PARTY.md`.
- Cadrage basé sur les huit coins des limites des objets projetés dans la vue. La caméra peut reculer davantage sur écran étroit ; la sélection utilise sa distance de visibilité.

## Vérifications

- `npm run check` via Portly : tous les tests, TypeScript et build de production passent. Avertissement Vite connu : bundle Three.js supérieur à 500 ko.
- Nouveau test `verify-mascot.ts` : sérialisation, duplication, annulation/rétablissement, mouvements en file, relecture de l’ajout, rejet du moteur volumétrique, ancrage du visage comparé à la SDF déformée, expressions et suppression des géométries.
- `verify-expression.ts` : planche d’états, priorités (l’impact interrompt la prise), deux contrôleurs indépendants, clignement, pause (`dt` 0), rembobinage et bouche bornée.
- `verify-bubbles.ts` : positions stables, intérieur de la goutte, qualité éco, deux mascottes, libération.
- Test de saisie : sélection au-delà de l’ancienne limite de 0,9 m, delta de déplacement en espace monde, changement d’outil pendant un geste.
- Tests de barre et d’aide mis à jour pour l’ajout explicite ; aucun texte inséré avant validation.
- Navigateur WebGPU réel : ajout de mascotte, déplacement en pause, annulation et rétablissement. Aucune erreur ou alerte dans la console de l’onglet de contrôle.
- Captures à 1280 × 720 et 390 × 844 dans `.impeccable/review/`, avec panneau Ajouter ouvert et fermé. Contrôles accessibles sans débordement horizontal ; barre sur deux lignes sur mobile.
- Détecteur Impeccable sur les fichiers UI modifiés : aucune observation.

## Limites du périmètre

Le visage est disponible dans le moteur hybride. Le laboratoire volumétrique fusionne les identités : le passage à ce moteur est refusé tant qu’une mascotte est présente, avec un message explicite. Le rendu réel des exports animés avec mascotte n’a pas fait l’objet d’une capture complète image par image ; ils utilisent la même scène et la même horloge déterministe que la prévisualisation.
