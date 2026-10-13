# 001 — Borner le rattrapage interactif et unifier la prise après rotation

- Statut : FAIT pour le périmètre nommé — horloge, prise, recette longue et profil des cages ; voir [preuves du 19](../docs/verification/fondations-2026-09-19.md), [recette longue](../docs/verification/gestes-2026-09-29.md) et [profil des cages](../docs/verification/cages-2026-09-29.md). Aucun gain d’affichage n’est revendiqué. Les extraits ci-dessous décrivent la baseline auditée.
- Commit audité : `573d358` + modifications locales au 19 septembre 2026
- Importance : HIGH
- Catégories : performance, continuité des gestes, physicalité
- Périmètre estimé : runtime, transformations de prise, diagnostics et vérifications associées ; 3–5 jours après baseline

## Problème et preuves

Le moteur utilise un pas fixe, mais le rattrapage actif n’est pas plafonné. [hybrid.ts:54](/Volumes/Dev/Code/Jelly-text/src/engines/hybrid.ts:54) :

```ts
step(seconds:number,grab:GrabState|null):void{
  this.accumulator+=seconds;
  while(this.accumulator>=PHYS.step-1e-10){this.world.step(grab,this.reduced());this.accumulator-=PHYS.step;}
}
```

[runtime.ts:606](/Volumes/Dev/Code/Jelly-text/src/runtime.ts:606) transmet le delta de frame et avance aussi `simTime` et l’enregistrement de cette durée. La pause automatique au-delà de 500 ms laisse notamment passer un delta de 400 ms, soit environ 96 pas à 240 Hz. La classe `FixedStepper` n’est pas appelée par le chemin actif.

La prise utilise une ancre locale dont `localAnchor` retire le yaw, puis [world.ts:395](/Volumes/Dev/Code/Jelly-text/src/physics/world.ts:395) calcule :

```ts
const desiredX = grab.targetX - body.grabLocalX / sxz;
const desiredZ = grab.targetZ - body.grabLocalZ / sxz;
```

Le déplacement envoyé à la cage est également issu de différences monde. C’est une incohérence de transformations ; son effet utilisateur reste à reproduire avant correctif.

## Cible et conventions

Préserver `PHYS.step=1/240`, les checkpoints, l’unique transaction par geste et la progression exacte de la relecture/export. Le contrat public reste dans `src/app`; l’UI ne pilote pas directement `JellyWorld`.

Pour l’hybride interactif uniquement, proposer un delta simulé maximum de **0,05 s par callback**, correspondant aux douze sous-pas déjà prévus dans `PHYS.maxSubsteps`. Mesurer et conserver séparément le temps réel non simulé. Cette politique accepte un ralentissement ponctuel du temps simulé ; elle ne doit pas prétendre avoir simulé le temps écarté ni l’accumuler sans limite au callback suivant. Ne jamais appliquer ce plafond au parcours exact d’export ou de replay. La pause existante pour interruption longue reste explicite.

Les conversions de points s’appuient sur `localAnchor`/`worldAnchor` dans [topology.ts](/Volumes/Dev/Code/Jelly-text/src/sdf/topology.ts:50). Les conversions de vecteurs doivent appliquer rotation et squash sans translation. Ne pas mélanger mètres locaux, paramètres de forme et mètres monde.

## Étapes

1. Sur la baseline, ajouter une observation du nombre de sous-pas, du delta réel, du delta simulé et du temps non simulé. Utiliser le collecteur existant ; pas de journal par frame hors diagnostics.
2. Reproduire les hitches hybrides 100/250/400 ms et la prise hors centre après yaw de 90°. Ajouter un test de régression ciblé pour le décalage si la reproduction le confirme.
3. Dans le chemin interactif du runtime, calculer une seule durée simulée bornée. Utiliser cette même durée pour physique, locomotion, `simTime` et horloge d’enregistrement. Conserver la mesure de frame réelle pour le diagnostic et Auto. Vérifier les fractions résiduelles du moteur.
4. Préserver les appels exacts du moteur dans relecture/capture. Tester qu’un clip d’une durée donnée effectue toujours le nombre de pas attendu, quelles que soient les durées de frames du navigateur.
5. Centraliser les transformations de prise. Calculer l’offset monde correspondant à l’ancre locale, et reconvertir la demande de déformation monde en vecteur local. Examiner explicitement le rôle de la cage déjà déformée pour éviter de compter deux fois son déplacement.
6. Profiler huit visages et les tableaux de cage. Réutiliser les buffers seulement si les allocations expliquent une part significative des pics ; les caches de poses relèvent du plan 003.

## Limites de périmètre

Ne pas changer de solveur ni de fréquence physique. Ne pas modifier les lois MPM : son budget interactif demande une qualification distincte. Ne pas réactiver `FixedStepper` en supprimant son accumulateur sans vérifier les contrats d’horloge. Conserver les modifications locales préexistantes ; si le code diffère des extraits, revalider le diagnostic avant intervention.

## Vérification

Utiliser Portly pour chaque commande de test/build :

```sh
portly status
job_id="$(portly temp 'npm run check' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
portly wait "$job_id"
```

Tests utiles : sous-pas bornés en interaction mais exacts en export ; événements enregistrés sur la bonne horloge ; prise aux quatre yaw, avec squash et tailles différentes ; annulation par Échap, perte de capture et flou ; un undo complet par geste.

Recette sensible : 50 prises successives sur une lettre et une mascotte ; une série après Explorer ; relâcher pendant un ralentissement ; rejouer le clip. Le point attrapé reste sous la cible, le visage suit le corps et aucun geste n’est bloqué. Capturer une séquence ralentie pour inspecter les changements de direction.

Terminé lorsque le scénario de prise est corrigé avec preuve, les hitches ne provoquent plus de rafale hybride supérieure au budget proposé, et replay/export/history passent sans dérive de temps. Publier les distributions de frames observées, sans promettre un gain avant mesure.
