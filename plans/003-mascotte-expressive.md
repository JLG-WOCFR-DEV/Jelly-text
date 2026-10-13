# 003 — Affiner les réactions et éviter le travail facial inutile

> Mise à jour du brief personnage, 25 septembre : suivre en priorité [004 — Personnage Softie, IA / effort](/Volumes/Dev/Code/Jelly-text/plans/004-personnage-softie-ia-effort.md). Retirer les joues dans le runtime et la planche ; visage composé uniquement d’yeux, bouche et sourcils. La fermeture des yeux et la continuité expressive priment sur les optimisations non mesurées.

- Statut : PARTIEL — expressions, mouvement réduit et paupières livrés dans le plan 004 ; optimisation faciale encore à mesurer plus finement (~1,7 ms CPU médian pour huit personnages actifs). Voir le [reste à faire consolidé](004-personnage-softie-ia-effort.md). Les extraits ci-dessous décrivent l’état du 19 septembre, pas les défauts actuels.
- Commit audité : `573d358` + modifications locales au 19 septembre 2026
- Importance : MEDIUM
- Catégories : interruptibilité, performance, accessibilité
- Périmètre estimé : contrôleur facial, présentation et tests existants ; 2–4 jours

## Problème et preuves

Le contrôleur possède déjà repos, curiosité, marche, effort, décollage, impact, joie et sommeil. Il faut affiner cette base.

[expression.ts:218](/Volumes/Dev/Code/Jelly-text/src/graphics/expression.ts:218) choisit toujours le repos quand le mouvement réduit est actif :

```ts
if (cues.reduced) {
  this.situation = "rest";
  this.pose = situationPose("rest", cues, this.phase);
```

C’est un comportement documenté, à faire évoluer comme choix produit : les poses peuvent renseigner sur une prise ou un impact sans clignement ou balancement automatique.

[mascot.ts:167](/Volumes/Dev/Code/Jelly-text/src/graphics/mascot.ts:167) reprojette toutes les pièces à chaque rendu ; `applyPose` marque la position modifiée et recalcule les normales même en pause :

```ts
position.needsUpdate = true;
part.mesh.geometry.computeVertexNormals();
```

Le coût réel doit être attribué par profil, particulièrement à huit personnages.

## Cible et conventions

Conserver un `FaceController` par objet, l’horloge simulée, les phases déterministes, les priorités existantes et l’interpolation exponentielle. Aucun minuteur aléatoire indépendant. Les mêmes entrées doivent donner les mêmes poses à la relecture.

En mouvement réduit, conserver des poses informatives de prise, marche et impact, avec clignement, balayage autonome et balancement supprimés. Pour les changements de pose, utiliser une réponse immédiate ou très brève après essai ; ne pas imposer un nouveau mouvement décoratif. La pause continue de figer les expressions.

## Étapes

1. Mesurer séparément CPU du contrôleur, projection des sommets et normales sur 1/8 mascottes, actives puis en pause. Garder le rendu GPU hors de cette mesure CPU.
2. Mémoriser les entrées qui déterminent la géométrie : pose, transformation corporelle, cage, taille, squash. Ne reprojeter et ne téléverser que lorsqu’elles changent ; utiliser des versions ou buffers réutilisables, pas un `JSON.stringify` de chaque sommet.
3. Retirer uniquement les courts-circuits qui suppriment les poses informatives en mode réduit. Conserver les branches qui inhibent déjà clignement et balancement. Adapter explicitement les tests qui documentaient l’ancien choix.
4. Faire dépendre l’intensité de l’effort de l’étirement local et celle de l’impact de son intensité physique. Introduire les données manquantes dans les événements/états de façon déterministe et versionner les formats si nécessaire.
5. Affiner le regard vers le point manipulé et la récupération après impact. Tester l’interruption effort→impact→joie→repos, sans redémarrage brutal. Réserver l’anticipation de saut à une amplitude légère ; elle ne doit pas retarder l’impulsion commandée.
6. Examiner séparément le maintien de bulles statiques en mouvement réduit. Leur retrait actuel est documenté ; ne pas modifier silencieusement le contrat sans mise à jour des tests et documents.

## Limites de périmètre

Ne pas réécrire le contrôleur ni importer un runtime d’avatar. Ne pas ajouter d’IA conversationnelle, d’accessoires ou de sons dans ce lot. Ne pas animer en continu des corps endormis pour simuler la vie. Si le rendu facial CPU n’est pas un coût significatif, ne pas lancer un portage GPU.

## Vérification

Tests existants `verify-expression.ts`, `verify-mascot.ts`, `verify-bubbles.ts`, relecture, puis `npm run check`, toujours via Portly. Ajouter une assertion de non-mise à jour géométrique lorsque les entrées restent identiques et une assertion de rafraîchissement lors d’une modification pertinente.

Recette : planche de huit situations, prise au bord, marche tournée, saut et trente rebonds ; deux mascottes doivent garder des réactions indépendantes. Activer le mouvement réduit et contrôler les mêmes situations. Mettre en pause, tourner la caméra, reprendre et rejouer l’enregistrement. Vérifier à vitesse réduite la bouche, les paupières et l’attachement au corps.

Terminé lorsque les expressions contextuelles restent lisibles, les interruptions sont continues, replay/pause sont cohérents et le coût évité en état inchangé est démontré sans perte de réaction au pointeur.
