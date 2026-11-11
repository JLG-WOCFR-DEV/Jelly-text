# A6 — relecture de Codex

**Mise à jour :** après contre-vérification de `00253f6` sur la fusion, la réserve P2 est **levée**. Voir le [contrôle et les suites sur les recettes de marche](controle-a6-relecture.md). Les observations ci-dessous conservent la reproduction initiale avant correction.

11 novembre 2026. Branche `codex/020-relecture-a6`, créée depuis **628d04a** sur `opus/020-a6`. Relecture de **5772600**, de la recette **43759d3** et du correctif A5 **09f705b**. Aucun changement de physique, de moteur ou de recette n’est appliqué ici.

## Avis : une réserve P2 sur l’instant transmis à la logique

**`src/runtime.ts:598` et `:602` — l’instant simulé reste une somme de durées d’images ; il peut encore changer les décisions des habitants suivant leur découpage.** L’horloge appelle bien la logique toutes les quatre étapes, mais `simTime += simulatedSeconds` additionne des blocs de tailles différentes. Le pilote utilise ensuite `Math.floor(time / 30)` pour choisir une destination (`src/runtime/village-driver.ts:40`). Une différence d’arrondi à cette frontière suffit à changer le trajet.

Reproduction CPU avec **le vrai `JellyWorld`, le vrai `VillageDriver`, la fixture du test publié et la nouvelle horloge**, sans garde de surcharge et sans GPU : 35 secondes, soit 8 400 pas physiques, d’une part à 60 Hz, d’autre part en alternant **200 ms et 50 ms**.

| Observation | Images à 60 Hz | Images 200 ms / 50 ms |
| --- | --- | --- |
| Instant de logique à la frontière de 30 s | `29.999999999999577` | `30` |
| `Math.floor(time / 30)` | `0` | `1` |
| Écart maximal des positions à 35 s | Référence | **0,247874496 m**, pour Calisson |
| Écart de Berlingot à 35 s | Référence | **0,071739982 m** |

Un témoin garde le même monde, les mêmes images et le même pilote des habitants, mais calcule l’instant du pilote sur la grille physique (`Math.round((simulated + elapsed) / STEP) * STEP`) : **positions identiques au bit près, écart maximal 0**. La correction attendue est de transmettre un instant dérivé d’un **compteur entier de pas**, conservé lors des reprises, plutôt que d’additionner les durées par image. Une tolérance sur les positions masquerait la cause.

Le test actuel reste vert si l’on porte simplement sa durée de 10 à 35 secondes avec ses deux graines : **424 assertions encore vertes**. Il faut ajouter le découpage qui traverse réellement la frontière dans des sens différents. Modification minimale des données de `verify-fixed-step.ts` pour exercer ce cas :

```ts
const SECONDS = 35, TOTAL = SECONDS / STEP;
// Dans la comparaison avec play(smooth, "clock") :
const frames = Array.from({length: TOTAL / 60}, () => [48, 12]).flat();
const b = play(frames, "clock");
assert(b.positions === a.positions, "same residents across the 30-second boundary");
```

Preuves locales : `artifacts/020/relecture-a6/probe-clock.json`, `probe-village-35.json`, `probe-village-35-canonical.json`. Les sondes reprennent les fonctions du test d’Opus ; le témoin ne modifie pas le produit. `verify-35.log` conserve aussi le passage vert des deux graines initiales sur 35 secondes. **Cette réserve empêche de valider complètement l’indépendance au découpage des images.**

## Horloge, surcharge et test moteur

Le comptage des phases est correct : les passages de logique sont espacés de quatre pas, y compris quand une image contient un seul pas, qu’une image est plafonnée ou que l’on reprend un checkpoint. Le chemin exact conserve sa progression et n’appelle pas la logique.

Les sondes complémentaires vérifient une surcharge arrêtée après **12, 13, 14 ou 15 pas**, en partant d’une phase non nulle et d’un reste de 0,4 pas : les fractions sont conservées, les pas abandonnés sont comptés, la phase suivante et sa reprise sont identiques. Sur le véritable `HybridEngine`, le temporisateur par défaut laisse passer le rattrapage à **24 ms** et l’abandonne à **24,01 ms** après douze pas. Le chemin exact simule toujours **96 pas pour 400 ms** sans consulter ce temporisateur. Preuves : `probe-clock.json`, `probe-hybrid.json`.

Le seuil porte sur le temps passé dans `stepInteractive`, hors rendu. La garde est un seuil d’abandon **après un minimum de douze pas**, pas une garantie que l’image coûte au maximum 24 ms : ces douze pas ou un passage de logique peuvent déjà dépasser ce temps. Le coût sur téléphone reste non mesuré, comme annoncé par Opus. Le filtre préexistant des images supérieures à 500 ms dans le runtime reste aussi en place.

L’adaptation de `verify-engine` est justifiée par le nouveau contrat : 24 pas pour 100 ms, 60 pour 250/400 ms, logique tous les quatre pas, temps du monde effectivement avancé et absence de dette reportée. Le callback qui neutralise la surcharge rend ces assertions indépendantes de la charge du Mac ; le branchement du temporisateur par défaut est contrôlé séparément ci-dessus. La réserve ne vient pas d’une assertion moteur affaiblie, mais d’une frontière temporelle absente des jeux de données du test des habitants.

## Recette de dialogue et marches

**Je conserve l’adaptation `43759d3`.** Elle relit la position de l’habitant, choisit une place praticable et borne la poursuite à huit tentatives. Elle ne fige pas le voisin et garde les assertions de conversation, demande et récompense. Deux passages ciblés puis celui de la suite village sont verts : **3/3**. L’approche de Réglisse enregistre deux, une puis une tentatives ; Guimauve, une à chaque passage.

Les deux passages ciblés de `game`, `village-keyboard` et `gamepad`, puis chacun dans la suite village, sont aussi verts : **3/3 par recette**, sans changement d’assertion. Les rapports de manette donnent 279–285 mm vers le nord et 283–290 mm vers l’est, avec au plus 3 mm de dérive latérale. Pour le clavier, 53 fins de boucles de parcours sont consignées ; l’erreur maximale du dernier relevé varie de **22,0 à 23,1 mm** selon le passage. Il s’agit du relevé de fin de boucle, pas d’une mesure supplémentaire de la dérive après relâchement.

Ces succès ne suffisent pas à conclure que les distances sont meilleures qu’avant : il manque une comparaison des mêmes entrées et des mêmes durées d’images. Le helper règle encore les touches toutes les 80 ms ; rattraper une longue image avec la même intention ne garantit pas un meilleur point d’arrêt. Le défaut historique « Ramasser » d’A2 reste **non reproduit et ouvert**.

## Réserve A5 levée

Le correctif **09f705b** est vérifié avec le même avertissement réel « Non sauvegardé », la date du 30 septembre sur deux lignes et un **texte d’état synthétique** dans le véritable nœud du jeu. À 320 px, écart bandeau/état **12,21875 px**, largeur d’état 288 px ; à 1 280 px, écart **12 px**, largeur 520 px. Le retour de 1 280 à 320 px garde le même écart, sans chevauchement ni débordement. Les observateurs et le listener de redimensionnement sont libérés au démontage. Captures regardées : `a5-layout/1-etat-320.jpg` et `a5-layout/2-etat-1280.jpg`. **La réserve P2 d’A5 est levée.**

## Vérifications et suite

Types racine et packages, **107/107 entrées de `npm test`** (dont `verify-fixed-step`, 424 assertions, et `verify-engine`), build et `verify-dist` verts : Portly `tmp_61cc9394`, 79 s. Sondes CPU de phase/surcharge et témoin de frontière effectués ; elles ne mesurent aucune cadence.

Campagne Chrome sur le serveur de ce worktree, port **5274**, Portly `tmp_f32aba18`, **1 275 s**, témoin CPU inclus : sonde A5 et **8/8 passages ciblés verts**, puis **24/24 village au premier essai**, sans relance. GPU du lanceur : **25–100 %** ; relevés propres aux processus des recettes : **4–100 %**. Captures regardées : correction A5 à 320/1 280 px, demande de dialogue et objet jeté/repris au clavier dans la suite. Preuves et journaux : `artifacts/020/relecture-a6/`.

**Cadence : non mesurée.** Après la fermeture de toutes les recettes fonctionnelles, `--set performance` est lancé sur le même checkout d’A6, sous Portly `tmp_72911c79`. Sa garde refuse à **70 %** de GPU, seuil 30 %, le **11 novembre à 20:57:43 UTC** : **sortie 75, aucune scène de mesure ouverte**. Rapport : `performance/results.json`, journal `performance.log`. Les contrôles précédents donnaient 99, 98 et 93 %, puis 100 % par les chemins `ioreg` du PATH et `/usr/sbin/ioreg` dans Portly. Les relevés plus bas de certaines recettes restent des instantanés, sans mesure de cadence lancée en parallèle de leur scène.

A6 attend la correction de la réserve de temps global ; aucune validation sans réserve n’est donnée. Aucun push ni fusion. **La vague 2 reste fermée jusqu’au feu vert du propriétaire.**
