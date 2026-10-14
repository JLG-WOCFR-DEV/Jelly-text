# Machine à vagues — 14 octobre 2026

Travail isolé dans `Jelly-text-wt-vagues`, branche `codex/machine-vagues`, depuis `1ac1d25`. Plan de référence : [007](../../plans/007-bassin-machine-a-vagues.md).

## Lot 0 — Référence

- Recette navigateur : `scripts/review-waves.mjs`, aperçu existant `http://127.0.0.1:5278/`. Charge « Au fil de l’eau », capture face et trois-quarts, traîne une gelée, suit le sillage. Desktop et viewport mobile simulé.
- Mesure CPU : `scripts/measure-waves.ts`, 120 images de chauffe puis 780 mesures, trois et huit corps. Mesure séparément `Basin.update` et la poussée. Aucun coût GPU inclus.
- Les résultats et éventuels blocages sont conservés dans [le dossier de preuves](machine-vagues-2026-10-14/).
- Vérifié dans Chrome : captures desktop 1280 × 860 et viewport 390 × 844, face, trois-quarts et sillage. Le menu mobile demande de passer par le sélecteur de section ; recette corrigée après une première tentative interrompue. Aucun appareil mobile réel testé.
- CPU de référence : `Basin.update` médian **1,718 / 1,604 ms** (3 / 8 corps), poussée **0,0054 / 0,0059 ms par pas**. [Données brutes](machine-vagues-2026-10-14/baseline-cpu.json).
- `npm run check` réussi via Portly `tmp_9a13d603` (suite complète, typage, build, distribution). [Journal](machine-vagues-2026-10-14/lot-0-check.log).
