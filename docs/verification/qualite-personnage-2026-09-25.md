# Qualité du personnage dans l’application complète

25 septembre 2026. Complément à la recette de subdivision et au lot 7 du plan 004.

## Correction de la remontée automatique

Après une baisse de qualité, Auto exigeait cinq fenêtres de trois secondes avec un p95 inférieur à 17,5 ms. Une cadence moyenne de 60 Hz pouvait donc conserver les caustiques à 256 px et les bulles réduites si les callbacks variaient légèrement.

Le critère devient **médiane < 17,5 ms et p95 < 18,5 ms**, toujours pendant cinq fenêtres consécutives. Le premier critère refuse une cadence uniformément lente ; le second refuse les retards récurrents. Les seuils de baisse, le délai entre changements et les profils manuels restent identiques. Auto vise toujours Équilibré (512 px), jamais Élevé automatiquement.

Le test déterministe dans `scripts/verify-services.ts` reproduit la chaîne : pression à 30 ms → baisse à 256 px → refus de remontée à 18 ms constants → refus lorsque 10 % des images prennent 21 ms → restauration à 512 px avec une cadence de 16,7 ms et une variation symétrique de ±1 ms. Cette trace est synthétique, inspirée des plages observées ; ce n’est pas un enregistrement des callbacks du navigateur.

- Avant correction : test en échec, Portly `tmp_a0b8e38a`.
- Après correction : test réussi, `tmp_1a4e2850`.
- Suite complète `npm run check` réussie, `tmp_9d2a5f8f` : tests, TypeScript, build et assets. Avertissement existant sur la taille du bundle.

La cause démontrée est le seuil p95 de récupération. Cela ne prouve pas la cause de la baisse initiale observée lors de la recette précédente.

## Application et WebGPU réels

Navigateur intégré Chromium 153, adaptateur Apple Metal 3, viewport déclaré 876 × 654, DPR 1. Profil **Élevé**, caustiques **1024 px**. Mesures de cadence des callbacks, pas temps GPU de rendu.

| Scène | Mesure | Médiane | p95 |
| --- | --- | --- | --- |
| JELLY + blob + mascotte, pont réel avec Y, 160 briques | 180 intervalles, scène stabilisée | 16,7 ms | 16,9 ms |
| Huit mascottes, 96 bulles, avant correction | Rapport de 4 048 intervalles | 16,7 ms | 17,5 ms |
| Huit mascottes, 96 bulles, contrôle final | Rapport de 1 437 intervalles, repos et un rebond | 16,7 ms | 17,7 ms |

La scène à huit personnages utilise 79 776 784 octets de buffers applicatifs, zéro brique commune au repos, sans dépassement. Un rebond de la dernière mascotte a été déclenché plusieurs fois dans l’interface : déformation, décollage, expression et retour au sol vérifiés visuellement. Aucune erreur ni alerte console relevée.

Les résultats en profil manuel n’établissent **aucun gain de vitesse** dû au correctif Auto. Les caustiques sont mises en cache au repos ; ces mesures ne constituent pas un benchmark de huit personnages en mouvement permanent, d’une grande fusion dynamique, d’un écran Retina ni d’un mobile. La restauration d’Auto est validée par le test du contrôleur ; le navigateur a servi à qualifier le rendu Élevé et les gestes.

![Rebond d’une mascotte parmi huit, profil Élevé](/Volumes/Dev/Code/Jelly-text/artifacts/audit-2026-09-25/quality-eight-bounce.png)

Preuves locales : `artifacts/audit-2026-09-25/quality-app-metrics.json`, `quality-eight-bounce.png`, `quality-check.log`.
