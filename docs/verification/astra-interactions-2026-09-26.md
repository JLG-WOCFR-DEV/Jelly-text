# Qualification Astra — interactions et onglet, 26 septembre 2026

Le complément H3 obtient **50 manipulations admises** et un **onglet réellement masqué avec reprise du moteur**. Aucun code de production modifié, aucun commit. Le checkout préexistant a été conservé. Ce travail ne mesure pas les performances et ne qualifie pas un téléphone.

## Gestes et historique

Recette `scripts/review-astra-interactions.mjs`, navigateur Chrome headed isolé, viewport 1280 × 800, serveur Portly existant `Jelly Text/dev`, `http://127.0.0.1:5273/`. Job final `tmp_0696a69c`, sortie 0, 118 s. La session navigateur va de 00:22:50 à 00:24:16 UTC. Preuve exhaustive : `artifacts/astra-personnage-2026-09-26/interactions.json`.

La mascotte témoin est rechargée et mise en pause avant chaque tentative pour stabiliser la visée. Le pointeur se déplace réellement sur la toile, appuie, glisse puis relâche ou envoie Échap. Une prise compte uniquement si, **avant** la fin, les trois valeurs sont présentes : `gesture=active`, `grabbing=1`, transaction non vide. Chaque tentative conserve les états avant, pendant, après, sa coordonnée et les compositions JSON avant/après. Trois essais au maximum par geste ; aucun échec n'est compté comme prise admise.

| Contrôle | Résultat |
| --- | --- |
| Déplacements avec relâchement admis | 25 |
| Déplacements puis Échap admis | 25 |
| Tentatives supplémentaires ratées | 3, conservées dans le journal ; 53 tentatives au total |
| État final de chaque prise admise | `gesture=rest`, `grabbing=0`, transaction vide |
| Déplacements modifiant les objets JSON | 25/25 |
| Échap restaurant exactement les objets JSON antérieurs | 25/25 |
| Annuler après premier déplacement | Objets JSON identiques à l'état avant |
| Rétablir après cette annulation | Objets JSON identiques à l'état déplacé |

La comparaison porte sur la liste complète `objects`, pas seulement une position arrondie dans le DOM. La session garde une 404 de ressource, sans erreur de page. Captures : `initial.png`, `move-release-after.png`, `cancel-escape-after.png`.

Limites : les cinquante gestes concernent le mode Déplacer ; ils ne sont pas cinquante malaxages. Le témoin est réinitialisé entre gestes : il ne s'agit pas d'une longue chaîne de cinquante entrées vérifiées par Undo/Redo. Undo/Redo est exercé sur un déplacement ; la restauration par Échap est comparée pour chacun des vingt-cinq cas. Le premier passage de 24 gestes reste archivé dans `interactions-first-24.json` (job `tmp_cd88dfe5`).

## Masquage natif

Les essais Playwright habituels restaient visibles, même sans `--disable-backgrounding-occluded-windows`. Le runtime Playwright installé active `Emulation.setFocusEmulationEnabled(true)` à l'initialisation d'une page (`playwright-core/lib/coreBundle.js`, ligne 37355). Désactiver l'émulation via une autre session CDP n'a pas suffi dans l'essai conservé `visibility-focus-reset-inconclusive.json`.

La recette finale `scripts/review-astra-visibility.mjs` lance **un Chrome temporaire isolé**, dans le groupe de processus du job Portly, puis s'y connecte avec `connectOverCDP(..., { noDefaults: true })`. Ce mode empêche Playwright d'activer son émulation de focus dans le contexte par défaut. Elle active ensuite un autre onglet et lit la première page sans la remettre au premier plan. Aucun getter `document.hidden` n'est remplacé, aucun `visibilitychange` synthétique n'est envoyé. La page réellement active détermine la visibilité.

Job final `tmp_a005e991`, sortie 0, 17 s. Preuve : `visibility-native.json`. Le script attend le moteur `hybrid`, la mascotte et `simulationTime` avant la mesure. Aucun flag GPU n'est ajouté dans cette recette native.

| Moment | `document.hidden` | Visibilité | Temps simulation |
| --- | --- | --- | --- |
| Avant | faux | visible | 0,318 s |
| Autre onglet actif | vrai | hidden | 0,351 s |
| Encore masqué, 1,5 s après ce relevé | vrai | hidden | 0,351 s |
| Retour, puis attente de 0,5 s | faux | visible | 0,918 s |

Deux événements natifs ont été reçus, caché puis visible, séparés de 2,0074 s. Le temps de simulation est resté figé pendant le masquage puis a repris ; il n'a pas rattrapé les deux secondes écoulées. Au retour : message vide, aucun `pageerror`, 77 933 740 octets, 25 géométries, 33 textures, 32 bulles. La capture `visibility-restored.png` montre la mascotte intacte et a été inspectée visuellement.

L'onglet était au repos, sans prise active : ce passage ne qualifie pas l'annulation d'une prise lors du masquage. Il ne remplace pas un essai mobile prolongé.

`visibility-native-before-runtime.json` conserve l'essai intermédiaire qui prouve seulement la visibilité réelle avant initialisation du moteur. Son ancien champ `hiddenSimulationFrozen=true` comparait deux valeurs absentes et **n'est pas une preuve de suspension** ; le script final exige désormais une valeur chaîne existante. Seul `visibility-native.json` qualifie la timeline.

Les navigateurs temporaires sont fermés en fin de recette. Aucun onglet utilisateur n'a été utilisé. Le `realHidden=false` dans `interactions.json` décrit l'essai Playwright standard de cette session ; la qualification native séparée ci-dessus clôt cette limite.

## Enregistrement et retour au début

L'audit en lecture seule du refus Grok ne justifie pas de correctif production. `runtime.ts:281–284` protège la composition interactive si elle diffère de la scène initiale du clip. Un déplacement émet `moveObjects` (`runtime.ts:555–563`) ; sa commande est enregistrée et le document courant change (`runtime.ts:245–260`). Lire et Exporter rejouent le clip puis restaurent la composition interactive grâce à `runExclusive` (`runtime.ts:161–165`). La protection explique donc le refus après édition enregistrée, sans empêcher la lecture.

Le journal Grok conserve les statuts du clip, mais pas ses événements ni ses documents comparés : il ne permet pas d'attribuer à lui seul l'écart précisément au glisser plutôt qu'à une autre édition. Aucun nouvel essai de capture vidéo ou d'archive PNG n'a été réalisé ici.
