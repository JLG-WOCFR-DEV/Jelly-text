# Revue Codex après la première livraison Grok

25 septembre 2026. Reprise dans la session Grok `01a0d961-709c-76e3-99de-9ccfed4d9323`.

## Correctif du visage

Relecture de `src/graphics/mascot.ts` et des ajouts de `scripts/verify-mascot.ts` : aucun défaut bloquant identifié. Le contrôleur continue de calculer les expressions avant de comparer la projection ; la signature inclut les composantes de pose, transformation et déplacements de cage utilisés par la projection. Le retour d'un visage masqué invalide le cache. Le calcul des normales reste borné aux géométries indexées créées par ce composant, avec repli sur Three.

Contrôle des 27 empreintes de la passation : seuls `src/graphics/mascot.ts`, `scripts/verify-mascot.ts` et `plans/004-personnage-softie-ia-effort.md` diffèrent. Cela confirme le respect du périmètre sur ces fichiers de référence ; ce n'est pas un inventaire exhaustif des nouveaux fichiers.

Vérification indépendante : job Portly `tmp_17b98814`, sortie 0, exécutant les scripts `verify-mascot.ts` et `verify-expression.ts`. Une première commande, `tmp_f867cdd8`, avait échoué car les alias npm `verify:mascot` / `verify:expression` n'existent pas ; les scripts ont ensuite été exécutés directement avec Node, selon package.json.

Les mesures du rapport Grok et leurs JSON indiquent 2,0 → 0,8 ms de CPU visage médian en rebond sur huit personnages. Elles ne montrent pas un gain de cadence d'affichage ; cette revue n'ajoute pas un nouveau benchmark.

## Correction de l'inspecteur de surface

Le moteur hybride transmet corps et ponts (`world.tethers()`) au maillage. L'inspecteur de développement appelait `evalDistance` avec les seuls corps. Une surface de pont pouvait donc être comparée à un champ différent de celui utilisé pour la dessiner.

Codex a ajouté les ponts en quatrième argument optionnel de `inspectSurface`, figé corps et ponts avant les lectures asynchrones, puis passé `host.tethers()` depuis la fixture mixte. Aucun moteur ou shader n'a été modifié. Typecheck de l'inspecteur : Portly `tmp_4e535fc1`, sortie 0 ; après mise à jour de l'appel de la fixture : `tmp_fe205080`, sortie 0.

Les anciens écarts de 3,3 / 4,0 / 7,4 mm restent des observations du diagnostic initial. La correction de l'outil ne prouve pas à elle seule leur disparition. Une nouvelle mesure B/O/8 avec les ponts est demandée à Grok, en conservant les anciennes preuves.

## Reprise confiée à Grok

La poursuite H3/H2 a été reçue dans la même session ; Grok a confirmé commencer par la lecture des chemins de chargement, d'enregistrement et d'erreur de budget. Les vérifications demandées sont : vingt cycles de chargement, cinquante gestes, pause et retour d'onglet, enregistrement/relecture/export ZIP à 30 images/s, endurance de cinq minutes, et refus de budget dans la véritable application avec récupération utilisateur.

Le complément sur l'inspecteur a été envoyé à cette session pendant son travail. Le rapport de référence reste [celui de Grok](grok-personnage-2026-09-25.md). À cet instant, ces nouvelles recettes ne sont pas encore validées. H5 reste non vérifié faute de téléphone physique.
