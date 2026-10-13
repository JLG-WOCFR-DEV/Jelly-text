# Barre supérieure, manipulation et mascotte

Vérifié le 16 septembre 2026, sur le serveur Portly `Jelly Text/dev`.

## Livraison

- Barre centrée en haut : annuler, rétablir, déplacer, malaxer, cadrer, pause, aide, réglages.
- Panneau Ajouter : insertion explicite d’un texte complet, d’une goutte, d’une mascotte, d’un bloc ou d’une rampe. La couleur se règle dans Matière, le reset dans Studio.
- Déplacer conserve la forme de l’objet, fonctionne en pause et regroupe tout le geste dans une transaction d’historique. Malaxer conserve l’interaction physique existante pendant la lecture.
- Mascotte à volume unique en goutte, visage (paupières, pupilles, regard, bouche, joues) interpolé par un contrôleur avant projection sur la cage. Identité conservée dans les scènes, duplications, annulations et commandes enregistrées. Clignements et bulles désactivés avec la réduction des animations du système.
- Petites bulles internes : un seul `InstancedMesh`, positions stables, déformées avec la cage. Qualité Éco les réduit (3 sur une mascotte, 0 à huit). Auto suit le budget adapté. Réduction des animations du système les retire.
- Matière : rugosité et speculaire rasant, épaisseur optique plancher, normales GPU plus lisses. Moins de surbrillance permanente sur les courbes.
- Reflets de studio précalculés, couche de surface plus brillante. Provenance dans `THIRD_PARTY.md`.
- Cadrage basé sur les huit coins des limites des objets projetés dans la vue. La caméra peut reculer davantage sur écran étroit ; la sélection utilise sa distance de visibilité.

## Vérifications

- `npm run check` via Portly : tous les tests, TypeScript et build de production passent. Avertissement Vite connu : bundle Three.js supérieur à 500 ko.
- Nouveau test `verify-mascot.ts` : sérialisation, duplication, annulation/rétablissement, mouvements en file, relecture de l’ajout, rejet du moteur volumétrique, ancrage du visage comparé à la SDF déformée, expressions et suppression des géométries.
- `verify-expression.ts` : planche d’états (8 situations dont Marche), priorités (l’impact interrompt la prise, la curiosité coupe la marche), deux contrôleurs indépendants, clignement, pause (`dt` 0), rembobinage, joie après impact, regard local après yaw, et bouche bornée.
- `verify-bubbles.ts` : un nuage instancié, intérieur (y compris squash), qualité Éco/auto, deux mascottes, cycle d’ajout/suppression sans fuite.
- Recette navigateur WebGPU, 16 septembre 2026, Portly `Jelly Text/dev` : Un visage high 6 bulles, Éco 3 ; Huit visages high 16, Éco 0. Réduction des animations → 0. p95 17,6 ms / médiane 16,7 ms après échauffement (cette machine, ~60 i/s). Ajout puis Annuler/Rétablir : géométries 73 ↔ 80, allocations 77,7 Mo stables. Mobile 30 i/s non mesuré.
- Lot 5, 16 septembre 2026 : barre de composition retirée. Aide Obstacles. Promenade + Bloc : marche Z (`walk`, déplacement XZ), saut (`lift`, `grounded=0`), atterrissage `impact`. PNG 1080 × 1080 dans le panneau Export. Clip 1,5 s relu. Message récupérable « interruption supérieure à 500 ms » après l’export. Preview HTTP compilé `127.0.0.1:5274` : accueil JELLY + goutte sur bois, sans bandeau de composition. HTTPS : `curl` HTTP/2 200, le navigateur agent refuse le certificat auto-signé. Archive ZIP 30 i/s non recettée en live.
- Test de saisie : sélection au-delà de l’ancienne limite de 0,9 m, delta de déplacement en espace monde, changement d’outil pendant un geste.
- Tests de barre et d’aide mis à jour pour l’ajout explicite ; aucun texte inséré avant validation.
- Navigateur WebGPU réel : ajout de mascotte, déplacement en pause, annulation et rétablissement. Aucune erreur ou alerte dans la console de l’onglet de contrôle.
- Captures à 1280 × 720 et 390 × 844 dans `.impeccable/review/`, avec panneau Ajouter ouvert et fermé. Contrôles accessibles sans débordement horizontal ; barre sur deux lignes sur mobile.
- Détecteur Impeccable sur les fichiers UI modifiés : aucune observation.

## Limites du périmètre

Le visage est disponible dans le moteur hybride. Le laboratoire volumétrique fusionne les identités : le passage à ce moteur est refusé tant qu’une mascotte est présente, avec un message explicite. Le rendu réel des exports animés avec mascotte n’a pas fait l’objet d’une capture complète image par image ; ils utilisent la même scène et la même horloge déterministe que la prévisualisation.
