# Reprise avec Astra — 26 septembre 2026

Le travail de Grok a été relu avec GPT-6 Astra dans le checkout existant. Grok avait terminé sa reprise ; aucune nouvelle consigne ne lui a été envoyée pendant cette qualification. Aucun changement de production, dépendance, commit ou déploiement dans cette reprise.

## Acquis vérifiés dans les preuves

- Le coût CPU facial médian passe de 2,0 à 0,8 ms dans les trois recettes Grok à huit personnages en rebond. La cadence reste autour de 16,7 ms ; aucun gain de FPS n'est revendiqué.
- L'erreur des contacts B/O/8 venait de l'inspecteur qui omettait les ponts. Sur les mêmes poses, les maxima passent de 3,271 / 3,957 / 7,422 mm à 0,066 / 0,088 / 0,066 mm, avec zéro bord ouvert. Le maillage de production n'a pas été modifié.
- La scène dépassant 384 briques est refusée dans l'application avec message et conservation de la mascotte précédente. Recharger la scène témoin efface l'erreur ; la pause est conservée.
- Vingt cycles de chargement et cinq minutes sur la même scène n'ont pas montré de dérive des compteurs observés. Cela ne constitue pas une preuve générale d'absence de fuite mémoire.
- Le ZIP contient 22 PNG de 1080 × 808 pour le clip de 675,8 ms à 30 images/s. Les images sont différentes et `loop` vaut faux.

Sources : [rapport Grok](grok-personnage-2026-09-25.md), JSON et images dans `artifacts/grok-personnage-2026-09-25/`. La [revue Codex initiale](revue-codex-grok-2026-09-25.md) avait déjà relancé avec succès les tests personnage et expression.

## Corrections de qualification apportées par Astra

Les « cinquante gestes » étaient cinquante tentatives : douze boutons rebond, vingt-cinq prises touchant le corps et treize ratés. Le journal Grok ne conservait que huit échantillons et le dernier résultat. Son rapport et son retour ont été corrigés pour ne pas les présenter comme cinquante manipulations physiques réussies.

Le refus de Retour au début après édition de la composition est un garde-fou explicite de `src/runtime.ts`, cohérent avec les tests UI. Lire et Exporter utilisent une scène temporaire puis restaurent la composition interactive. Une commande de déplacement peut modifier cette composition ; le journal initial ne conserve pas assez de détails pour attribuer individuellement l'édition au glisser. Aucun correctif du runtime n'est justifié par ces seules preuves.

La qualification complémentaire des prises, Échap, Annuler/Rétablir et visibilité est documentée séparément dans [la recette d'interactions Astra](astra-interactions-2026-09-26.md). Elle obtient **25 déplacements admis et 25 annulations admises**, sur 53 tentatives dont trois ratés conservés. Les 25 annulations restaurent exactement les objets du document ; Annuler puis Rétablir restaure exactement les états avant/après du premier déplacement. Aucune erreur de page relevée.

Le masquage a finalement été obtenu dans Chrome natif temporaire, sans émulation forcée du focus. Les événements réels passent de `hidden` à `visible` : le temps de simulation reste à 0,351 s pendant environ deux secondes masquées puis avance à 0,918 s après retour, sans message d'erreur. Les ressources suivies restent identiques. La preuve est `visibility-native.json` ; les essais antérieurs inconclusifs sont conservés. Ce résultat qualifie un retour court au repos sur cette mascotte, pas une longue suspension mobile ni une interruption pendant une prise.

## Softie réel enfin observé

Le site [Softie](https://softie.520ai.site/) a chargé son personnage 3D dans Chrome le 26 septembre. L'écran d'attente ne bloque donc plus la comparaison. Les contrôles étaient actifs, le bouton Poke me a déclenché une réaction du corps et du visage, et aucune erreur de page n'a été relevée par la recette dédiée.

Recette reproductible : `scripts/review-astra-material.mjs`, job Portly `tmp_1997b507`, sortie 0. Chrome 153.0.8010.54, viewport 1440 × 1000, rendu local en surface lisse, une mascotte, 32 bulles, vues yeux ouverts/mi-clos/fermés. Ce job fournit des captures, pas un benchmark de performance ni une mesure de durée des paupières. Les deux scènes ont des éclairages et couleurs différents ; les captures ne permettent pas d'attribuer tous les écarts au seul shader.

### Référence Softie actuelle

![Gel Softie 3D pendant une fermeture des yeux](/Volumes/Dev/Code/Jelly-text/artifacts/astra-personnage-2026-09-26/softie-live.png)

![Réaction Softie au bouton Poke me](/Volumes/Dev/Code/Jelly-text/artifacts/astra-personnage-2026-09-26/softie-poke.png)

### Personnage Jelly actuel

![Jelly, surface lisse, yeux ouverts et 32 bulles](/Volumes/Dev/Code/Jelly-text/artifacts/astra-personnage-2026-09-26/jelly-open.png)

![Jelly, paupières fermées en arcs](/Volumes/Dev/Code/Jelly-text/artifacts/astra-personnage-2026-09-26/jelly-closed.png)

Lecture visuelle : Softie présente une couleur intérieure plus soutenue, un bord inférieur lumineux, deux grands reflets et des bulles aux contours plus contrastés. Jelly présente déjà un volume lisse, des reflets larges, des inclusions et une fermeture en arc sans pupille débordante, mais le résultat de cette scène témoin reste plus pâle. Les inclusions se lisent moins nettement dans les zones claires. Le visage Jelly conserve bien uniquement yeux/pupilles, bouche et sourcils.

## Priorités de finition IA / effort

Les charges sont relatives, pas des promesses de durée. Ces lignes sont les prochains travaux possibles, pas des modifications déjà implémentées.

| Ordre | Travail | IA / effort | Charge | Validation |
| --- | --- | --- | --- | --- |
| 1 | Préparer des variantes de lumière et d'absorption bleue à cadrage/couleur fixes, fond neutre puis bois | Astra / xhigh | M | Profondeur colorée et bord lisibles, grands reflets sans masquer le visage ; retenir une variante visuellement meilleure |
| 2 | Rendre les bulles plus lisibles par taille/profondeur/contraste avant d'augmenter leur nombre | Astra / high | M | Pas de fuite ou scintillement ; comparer 1/4/8 mascottes et Éco avec le budget existant |
| 3 | Comparer une séquence normale et ralentie des paupières et de la réaction pression/relâchement | Astra / high | S–M | Continuité ouverte → fermée → ouverte, pas de saut à l'interruption ; aucun temps de Softie inventé depuis une capture |
| 4 | Appliquer un éventuel réglage retenu aussi à la fusion, puis requalifier O/B/8 et PNG/replay | Astra / high | M | Aucune rupture optique peau/union ; lettres et limites de capacité préservées |
| 5 | Vérifier toucher, chauffe, 1/4/8 mascottes et reprise après arrière-plan sur téléphone réel | Astra / high, avec appareil | M | Appareil/OS/navigateur documentés, mesures et gestes réels ; DPR du Mac insuffisant |

Le visage reste limité à yeux, bouche et sourcils. Le grain de surface, les joues, les accessoires, le MP4 et une refonte du solveur ne font pas partie de cette finition.
