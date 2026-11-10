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
