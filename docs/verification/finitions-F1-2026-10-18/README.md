# F1 — Décor au clavier et annonces

Livré : un seul arrêt Tab par groupe, flèches avec bouclage, Début/Fin, Espace/Entrée. Les flèches prévisualisent le choix en gardant le groupe ouvert ; une activation ferme et restitue le focus. Échap et clic dehors le restituent aussi. Sur téléphone, le déclencheur est Plus.

Le service vocal existant reçoit le lieu accepté et l’heure après validation, jamais chaque aperçu du curseur. Les bassins restent indisponibles en volumétrique. Fermer pendant l’admission d’un geste ne laisse pas de transaction. Le slider partagé attend l’admission avant de traiter le `change` natif ; une annulation invalide son admission en cours.

## Vérification

```sh
node --experimental-strip-types scripts/verify-ui-decor.ts
node scripts/review-decor.mjs http://127.0.0.1:5284/ docs/verification/finitions-F1-2026-10-18/accepted
npm run check
```

Toutes les commandes passent par Portly. **25 assertions nouvelles**, 40 assertions Lumière conservées. `npm run check` vert, job `tmp_247bf32d`, 63 s (`check.log`). Chrome installé visible, WebGPU : Mini-ville → Rivière aux flèches, Tab entre les groupes, réglage natif à **21 h**, annonce finale exacte, retour du focus après Échap, choix et clic dehors. Captures et `review.json` dans `accepted/`. Cadence finale indicative : p95 **18,3 ms**, médiane 16,7 ms.

Les premières tentatives restent conservées : elles ont révélé la fermeture après Tab, la course input/change et la priorité d’Échap du contrôleur de scène. Elles sont corrigées dans la tentative `accepted`, sans retirer d’assertion.

## Limites

Recette de bureau sur ce Mac, pas de téléphone physique. La file vocale espace ses messages ; les touches successives sont des gestes distincts. Poids de première visite : mesuré en F4. Aucun fichier protégé touché.
