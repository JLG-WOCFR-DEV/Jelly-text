# V1 — Ramassage et poches

Seize trouvailles déterministes par jour, avec emprise sèche vérifiée depuis les mêmes solides et eaux que `floor-seating`. Cristaux dans les rues, berlingots près de l’eau, dragées sous les arbres et plume rare. Quatre `InstancedMesh`, rebond sur l’horloge de simulation, immobile en mouvement réduit. Action E ou Entrée pendant Incarner, bouton tactile et étiquette au-dessus de la cible. Rayon conservé à 6 cm.

Poches de 20 cases, piles de 10, retraits et ajouts atomiques. I ouvre la feuille ; Jeter repose une unité près du joueur. Bonbonthèque de 30 descriptions avec date de première trouvaille. Les annonces et deux sons synthétiques utilisent les services existants. Échap ferme les poches avant de quitter Incarner : le port du runtime traite cette priorité sans modifier `input.ts`.

## Vérifications

Via Portly, serveur `http://127.0.0.1:5286/` : `npm run check`, puis `node scripts/review-village-items.mjs <base> docs/verification/village-V1-2026-10-22/valide`.

`verify-village-items` : **26 assertions**, déterminisme, seize emplacements secs, empilement, refus atomique des poches pleines, collection et renouvellement. Contrôle complet vert dans `check-final.log`.

Chrome installé visible, WebGPU : cinq actions E réussies, poches contenant **5 unités en 3 piles**, un objet jeté puis repris avec Entrée, dates de collection visibles et seize nouveaux objets le lendemain simulé. `valide/` contient captures et diagnostics, sans erreur JavaScript. Les premières tentatives ont révélé la priorité d’Échap, corrigée. Le pilotage Studio arrondit aussi les trois champs à leur pas natif de 0,1 cm et attend l’application physique avant de poursuivre ; aucun rayon ni attendu n’est réduit.

## État et limites

**Bloqué pour l’acceptation entièrement au clavier sans repositionnement :** cette tranche vérifie les actions au clavier mais place les cinq départs via les contrôles normaux de Studio. Une promenade continue reste à qualifier avec la navigation de V2. Les portraits sont encore des initiales, en attendant les aperçus du catalogue. Les objets volontairement jetés au sol vivent dans la session ; le stockage du village ne contient pas de positions physiques. Pas de téléphone réel.

Nouveaux actifs binaires : **0 octet**. Mesure avec trois habitants : sans objet pour ce lot, habitants encore à la maison. Les p95 indicatifs de 18–19 ms des captures ne sont pas un banc avec trois habitants ; charge à cinq minutes de 133 à 105 au début des essais, en baisse ensuite. Aucun fichier protégé modifié.
