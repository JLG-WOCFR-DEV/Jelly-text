# A1 — Séparer les recettes et la cadence

10 novembre 2026 · auteur : Codex · branche `codex/020-a1`.

Les budgets p95 quittent `village-events` et `village-residents`. Les assertions de population, de déplacement, de météo et de mouvement réduit restent fonctionnelles. `village-performance` conserve le budget de **20 ms** et mesure aussi la nuit sans fête, avec les horloges natives. Les fenêtres de trois minutes des habitants sont transférées, sans réduction, pour Auto et Équilibré ; la fête garde ses trente secondes. La suite `village` (et `tout`) exclut désormais la mesure ; elle se lance explicitement avec `--set performance`.

Avant tout lancement, `review()` contrôle les compteurs IOAccelerator. Le lanceur fait de même, y compris pour les anciennes recettes qui ne passent pas par ce helper. Au-delà de 30 %, arrêt avec code 75, rapport du GPU et motif lisible ; les recettes suivantes ne sont pas lancées. Un Mac sans compteur exploitable échoue explicitement. Sur les autres systèmes, le GPU est déclaré non mesuré. Aucun contournement du seuil, aucune intervention sur les autres projets.

Vérifications par Portly, dans ce worktree uniquement, serveur `Jelly Text Codex 020/dev`, port **5274** (le port 5273 appartient à Opus) :

- `npx tsc --noEmit -p .`, puis `npx tsc --noEmit -p packages` : verts.
- `npm test` : **103/103** verts (`tmp_e61e164a`).
- `node --test scripts/review-gpu.test.mjs` : **5/5** verts (`tmp_5382bc90`), dont lancement direct et suite arrêtés avant navigateur par un compteur simulé à 54 %.
- `village-events` : verte, GPU initial **5 %**, aucune erreur JavaScript. Capture `artifacts/020/a1/events/02-fete-des-lucioles.jpg` regardée : village et lucioles visibles. La cadence observée dans les données de scène atteint 33,3 ms à la fête ; ce n'est plus une assertion fonctionnelle.
- `village-residents` : premier contrôle bloqué à 48 %, puis nouvel essai bloqué à **59 %**, code 75. Aucun parcours de population validé sur cette session.

- `--set village` : **bloqué à 74 %**, code 75 (`tmp_4de05e59`), dès la première recette. Critère « suite verte sur machine chargée » **non mesuré** ; les quatre échecs de chargement du lot A2 restent à traiter. Mesure de cadence séparée : **non mesurée**, GPU occupé.

Les preuves locales volumineuses restent sous `artifacts/020/a1/` (ignoré par Git). Le contrôle du GPU peut interrompre la suite si la machine devient occupée entre deux recettes : c'est un blocage d'environnement, jamais un résultat vert.

Relecture croisée : **non relu**. Aucun relecteur Opus n'est disponible dans cette session ; le plan autorise le commit avec cette mention. Aucun fichier de sa zone n'a été modifié.

## Correction après la relecture d'Opus

Le propriétaire a transmis la relecture `opus/020-a4:docs/verification/020/a1-relecture-opus.md` et la règle 5 corrigée à `7570651`. La contradiction du brief initial est levée : les recettes fonctionnelles **continuent sous charge**. `review()` appelle maintenant `checkGpu()` pour ces sujets et consigne le GPU et la charge système dans `report.gpu`. Le lanceur consigne aussi ces valeurs pour chaque tentative. Seul `village-performance` appelle `requireFreeGpu()` et peut interrompre son ensemble avec le code 75.

`measure-render.mjs` contrôle lui aussi le GPU avant chaque lancement de navigateur ; en cas d'occupation, `measure.json` garde un statut `not-measured` et la mesure s'arrête avec le code 75. C'est l'unique fichier hors de la zone Codex modifié, explicitement demandé dans la relecture transmise. Le seuil de mesure est strictement **sous 30 %**.

Le relevé générique `report.cadence` est **retiré volontairement**. Cette courte fenêtre, jamais affirmée, était prise sur la première page encore ouverte, parfois en arrière-plan. La trace de cadence qualifiée demeure dans la recette dédiée ; les données de scène p95 déjà jointes aux captures restent disponibles. Aucune assertion de cadence n'est supprimée de `village-performance`.

Contrôle de la correction : TypeScript ×2, **103/103** tests CPU et **5/5** tests de garde verts (`tmp_8bf3d5e2`). Le test de politique injecte un GPU à 54 % : la fonction de recette fonctionnelle s'exécute et son rapport garde GPU et charge ; la suite fonctionnelle continue jusqu'à son dernier sujet ; la mesure seule est arrêtée avant navigateur. Les assertions fonctionnelles des recettes sont inchangées.

Résultat après correction :

- `village-events` : premier essai rouge sur « ninety visible festival fireflies » à 69 % de GPU ; rejouée seule, **verte à 62 %**. L'assertion des 90 lucioles est conservée.
- `village-residents` : **verte à 51 %**, 36 relevés de présence sur les deux périodes (`tmp_688ecd53`).
- Jeu `village` complet : **22/22 vertes en 1 087 s**, GPU initial entre **18 et 96 %** selon le sujet (`tmp_b8841278`, `artifacts/020/a1-correction/village/results.json`). Aucun nouvel essai automatique n'est compté dans ces 22 succès. Les quatre recettes d'A2 passent sur cette campagne ; leur défaut intermittent reste à rechercher dans le lot suivant.
- Captures regardées : habitants après trois minutes de jour, pluie, poches du jeu et options après rechargement du second onglet. La scène est rendue, les panneaux et les états attendus sont visibles.
- `measure-render` : un démarrage autorisé à **24 %** a mesuré le jour à **18,2 ms de p95**, puis le contrôle suivant a arrêté la nuit à **70 %**, code 75. Le rapport conserve la mesure partielle et `status: not-measured` (`tmp_6648ff56`). Cela valide le garde-fou réel, **pas la qualification complète jour/nuit**. `village-performance` n'a pas été mesurée dans cette correction.

Relecture : Opus a relu `e2084dc` et demandé la correction ci-dessus ; sa réserve est traitée et la politique est vérifiée par tests et par la suite complète. La correction finale n'a pas reçu une seconde relecture d'Opus.
