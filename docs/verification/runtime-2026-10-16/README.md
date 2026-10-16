# Extraction du runtime — 16 octobre 2026

## Implémenté

1. `runtime/explorer-session.ts` possède la transaction Explorer, ses touches, le contrôle physique, le retour, le suivi et les deltas de marche enregistrés. Les helpers publics de `explore-session.ts` restent en place. Première extraction : runtime de 940 à 840 lignes.

## Vérifié dans le navigateur

Après la première extraction, `scripts/review-climb.mjs` inchangé passe sur le serveur Portly 5273 (`tmp_76c0890b`). [Captures et mesures](explorer/review.json) : montée, rebord, saut, course clavier et pavé, exclusions, pause et interruption ; deux relectures sans écart. Captures de montée, rebord et saut relues visuellement. Les horodatages des captures interactives peuvent varier ; les assertions physiques et la double relecture restent identiques.

## Testé sur CPU

`verify-runtime.ts` : dix assertions directes sur la session avec un vrai corps physique et la vraie façade applicative. Admission, annulation et réadmission, commit de sortie, marche, saut consommé une fois, arrêt enregistré, récupération et mouvement réduit.

Première extraction : `npm run check` vert (`tmp_b9437add`), y compris TypeScript et compilation.
