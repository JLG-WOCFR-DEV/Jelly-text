# Runtime allégé — lot 6, 18 octobre 2026

## Implémenté

Mesure `wc -l src/runtime.ts` avant et après : **813 → 747 lignes, soit 66 lignes retirées** (minimum demandé : 60).

- `src/runtime/companion-session.ts` : réactions aux gestes et événements, indices, annonces, suivi des défis du salon, du bassin et de la ville, vibrations de saut et de contact. Les premiers succès passent toujours par Chrome pour les toasts et la célébration existants.
- `src/runtime/chimera-sync.ts` : synchronisation des greffes et positions, admission de « Devenir une chimère » / « Arracher une partie ». L’exploration et la fin de geste utilisent la même synchronisation ; l’ordre des dispatchs et commits reste conservé.
- Ports explicites, aucun état global. Rendu, chargements des décors, lumière cuite, physique et formats de documents inchangés. Aucun test existant modifié.

## Testé sur CPU

`npm run check` **vert**, job Portly `tmp_5268b632`, code 0, 81 s : tests, typecheck, build et distribution. Le nouveau `scripts/verify-companion-session.ts`, ajouté à `npm test`, passe **32 assertions** : défi direct, aucun défi/indice/annonce en relecture/export/enregistrement, célébration unique, vibrations de contact, greffe autonome avec annulation/rétablissement, greffe dans le geste sans étape séparée, garde revérifiée après attente.

Journal : `/tmp/codex-016/runtime-allege/check.log`.

## Vérifié dans le navigateur

Les **neuf recettes demandées passent**, inchangées, dans Chrome visible / WebGPU, sur le serveur Portly réutilisé `http://127.0.0.1:5284/` : `review-ergonomie`, `review-play-first`, `review-salon-basin`, `review-chimere`, `review-duo-chimera`, `review-video-chimera`, `review-ville`, `review-town-challenges`, `review-defis-bassin`. `review-joystick` passe également pour couvrir les vibrations déplacées.

La ville mesure **18,6 ms de p95 maximal**, sous le seuil de 20 ms. Le bassin vérifie nage, margelle, surf pour trois formes, eau calme négative, 24 confettis et leur absence en mouvement réduit. Captures examinées : mobile 390 px, chimère en promenade, ville, toast de tour et célébration du bassin. Aucune erreur JavaScript dans les rapports réussis.

Premier passage de `review-town-challenges` : attente du toast des deux ponts expirée, tour et fontaine déjà réussies. Une relance isolée **sans aucune modification du code ni de la recette** passe les trois défis, les toasts et les compteurs (job `tmp_7970f161`, code 0). Le premier échec est conservé ; le passage réussi se trouve dans `browser/retry-town-challenges/`.

Résultats, journaux et captures uniquement dans `/tmp/codex-016/runtime-allege/` : `browser/results.json` garde la première matrice, `browser/final-results.json` réunit les dix succès et les deux tentatives de ville. Aucun fichier historique de `docs/verification` réécrit.

## Refaire

Pour chaque recette, passer l’URL puis un dossier jetable. Exemple depuis ce worktree :

```sh
job_id="$(portly temp 'node scripts/review-town-challenges.mjs http://127.0.0.1:5284/ /tmp/codex-016/runtime-allege/reprise-town' --path /Volumes/Dev/Code/Jelly-text-codex-016 --timeout 30m)"
portly wait "$job_id"
```

## Limites

Aucun téléphone physique ; les vibrations navigateur sont observées par stub. Aucun push ni publication.
