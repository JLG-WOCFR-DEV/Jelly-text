# Scène héros, gel, toucher et humeur — recette du 14 octobre 2026

Plan : [006](../../plans/006-mascotte-niveau-apps.md). Captures : [heros-humeur-2026-10-14](heros-humeur-2026-10-14/).

## Fait et vérifié dans Chrome (localhost:5273, 1280 × 860)

| Sujet | Résultat | Preuve |
| --- | --- | --- |
| Scène héros | La démonstration Mascotte devient « Mascotte · Douceur au salon » : tapis, canapé, lumière douce. Le cadrage du salon dépend du contenu : une mascotte seule en plan rapproché, le mot JELLY garde sa vue large. Les compositions enregistrées gardent sol, lumière et caméra. | 01 → 02, `verify-ui-scenes` |
| Gel | Proposition Codex (pigment concentré, transmission 0,86, absorption ×1,18, émission du cœur) : bonbon pastel, mais laiteux et sans bulles (03). Retenu : pigment concentré et lueur du bord bas, transmission, absorption et épaisseur d’origine (04). Les lettres sont identiques au pixel près à l’œil (05/06). | 03, 04, 05, 06 |
| Bulles | Bord sombre plus large : les poches d’air se lisent sur un fond clair (tapis) comme sur un fond sombre. | 04 |
| Yeux | Encre moins réfléchissante : pupilles noires sous la lumière du salon. | 04 |
| Caresse → Câlin | Yeux fermés en arcs, sourire, ronronnement synthétisé, gel qui se penche sous la main. | 07, `data-face=cuddle` |
| Tape → Boop | Yeux ronds, bouche en « o », transition vive. Une tape est comptée au relâchement sans déplacement, même quand Déplacer a pris l’objet. | 08, `data-taps` |
| Chatouille | Trois tapes en 1,2 s : rire immédiat, bouche ouverte et langue, son de rire. | 09 |
| Tassement | Visage d’effort pendant 0,13 s avant le décollage. | 10 |
| Performance | p95 ≈ 18,7 ms pendant la recette (une mascotte, Chrome desktop). Peau qui respire : 0,09 ms CPU par mascotte (Node). | `review-mood.mjs` |

`npm run check` passe (tests CPU, TypeScript, build, `verify-dist`).

## Humeur portée par la matière

État par mascotte (joie, énergie, frayeur), en présentation seulement, sur l’horloge de simulation ; ni la physique ni la sauvegarde ne changent. Joie : gel plus lumineux, bulles qui montent. Fatigue : respiration lente et profonde, affaissement, teinte lavée, paupières lourdes. Frayeur après une chute dure : tremblement, sourcils levés. Tests : `verify-mascot` (humeur, phase de respiration continue, bulles qui rétrécissent avant de reboucler).

## Limites

- Sons : déclenchement vérifié (instrumentation de l’AudioContext), écoute humaine non faite.
- Humeur : couleur et pétillement validés par les tests ; les nuances visuelles après de longues sessions restent à juger à l’œil, tout comme le réglage de l’affaissement.
- Pas de mobile réel ni de mesure GPU matérielle.
- Codex n’a pas pu lancer Portly ni commiter depuis son bac à sable ; sa proposition a été intégrée et recettée ici.
