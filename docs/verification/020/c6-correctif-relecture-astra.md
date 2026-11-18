# C6 — contre-vérification du changement d’onglet et des portraits

Branche relue `codex/020-c6` à `770f224`. Le correctif `94a648e` fait suite à la première relecture Astra, `a404f17`, sur `f5d2abf`. Lecture du diff, de la réponse de Sol dans `c6-relecture.md` et de la ligne d’état. Essais sur le serveur Portly Astra, port 5275.

## Avis

**Avis favorable au correctif. Le P2 sur le changement d’onglet et le P3 sur l’identité du portrait sont levés.**

| Priorité | Conclusion |
| --- | --- |
| P1 | Aucun constat sur le correctif. |
| P2 | Levé. Trois allers-retours entre deux onglets Chrome conservent l’ammonite et son bouton focalisé. Un clic volontaire avance au trilobite. Échap rend le comptoir à Pistache. |
| P3 | Levé. Un portrait d’ammonite de 128 × 128 px substitué sur la carte du bar à la myrtille fait maintenant échouer la recette sur l’identité de l’espèce. |

## Perte de focus

Sur la révision précédente, Chrome avait émis un `blur` natif et la première carte avait avancé. Sur la livraison, `c6-controle-focus` passe avec un événement natif, document visible et focus perdu (GPU 80 %). L’ammonite conserve le bouton « Prise suivante ». Deux appuis volontaires sur Échap amènent successivement le deuxième fossile puis le comptoir.

La sonde indépendante `focus-natif/1` passe aussi (GPU 58 %). Elle désactive l’émulation de focus dans les deux onglets, exige un nouvel événement natif à chaque aller-retour et lit l’espèce tant que le jeu est à l’arrière-plan, puis au retour. Les trois lectures dans chacun des deux états donnent `nougat-ammonite`. Les captures montrent ensuite le trilobite, après clic, puis Pistache.

Mon ancienne sonde `astra-c6-focus` sort en erreur deux fois (GPU 61 puis 50 %). Ses deux rapports portent `synthetic=true` et enregistrent uniquement un événement de focus. Ils passent au trilobite après l’injection d’un `blur` alors que le jeu a déjà repris le focus. Ces deux erreurs sont conservées. Le cas utilisateur est couvert par les deux contrôles qui exigent la perte de focus native.

## Identité du portrait

- `village-activities` passe au premier essai (GPU 78 %, 21 captures). Les PNG du bar, de la fourmi et de l’oursin correspondent octet par octet aux trois fichiers attendus. Les cartes sont lisibles sur les captures à 1440, 390 et 320 px. `village-museum` passe également (GPU 72 %, cinq captures), y compris les cartes groupées et le retour au comptoir.
- Sur le témoin négatif, j’ai remplacé dans le navigateur l’image de la première prise par le PNG d’ammonite. Le titre reste « Bar à la myrtille », la spirale d’ammonite est visible et le décodage donne 128 × 128 px. La recette retourne 1 sur la comparaison des octets. La préparation du témoin s’effectue en mémoire avant les assertions de la recette.
- Les deux projets TypeScript et les **114/114 tests CPU** du groupe par défaut passent. Vite construit la distribution et `verify-dist` valide ses 198 assets. Les trois fichiers PNG aux noms hachés, demandés en HTTP sur 5275, sont identiques aux originaux. Les parcours Chrome ci-dessus utilisent la version de développement.

Le lanceur de mes deux témoins s’est terminé à 127 après avoir écrit les deux rapports, faute de `rg` dans son environnement Portly. La vérification séparée des sorties 0 (trois changements natifs) et 1 (mauvais portrait, erreur d’identité attendue) passe sur les rapports conservés, job `tmp_db8bb236`.

## Promenades et limites

- `village-herbarium` passe au premier essai sur le correctif (GPU 70 %, 13 captures). Les 33 marches enregistrées et la pêche près du salon sont exercées. Les deux échecs sur la révision initiale restent documentés dans `a404f17`.
- `village-frost` passe au premier essai (GPU 78 %, 12 captures). Après la pêche et la fermeture volontaire de la carte, le scénario utilise successivement les deux promenades au salon puis atteint les commerces. Les rapports Chrome de cette contre-vérification n’enregistrent aucune erreur JavaScript ou de rendu.
- La cadence reste non mesurée. Les parcours n’exercent ni un téléphone ou une manette physiques, ni un lecteur d’écran système. Les pertes de focus observées sont natives, avec `document.hidden=false` à l’instant du `blur`. La mise en veille du navigateur mobile reste non vérifiée.
- Je n’ai relancé ni la suite entière ni `game-camera` sur ce correctif de carte. Le rouge de caméra et les 14 recettes sans verdict consignés par Sol demeurent ouverts pour cette révision. Journaux, captures et rapports locaux dans `artifacts/020/astra/c6-correctif/`.
