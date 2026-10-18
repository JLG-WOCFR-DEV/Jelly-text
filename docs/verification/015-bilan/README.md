# Reprise 015 — bilan des déblocages, 18 octobre 2026

Worktree `/Volumes/Dev/Code/Jelly-text-codex-015`, branche `codex/015-deblocages`, serveur Portly `jelly-codex-015`, **http://127.0.0.1:5283/**. Aucun push ni publication.

## Livraisons

| Lot | État et commit | CPU | Chrome réel visible, captures et mesures |
| --- | --- | --- | --- |
| A — Joystick | Livré, `e5b7ea7` | 66 assertions de déplacement, 37 de commandes tactiles ; physique analogique ×2 | 390 × 844 tactile : 10,74 / 42,44 cm en 1,5 s, bord/mi-course **×3,95**, arrêt après relâchement ; demandes de vibration 12 ms et mouvement réduit vérifiés |
| B — Bassin | Livré, `f649f1a` | 1 742 assertions ; bunny **7,247**, mochi **5,107**, cloud **10,062 mm** de remontée en ≤0,4 s ; trois positifs en Houle, trois négatifs en eau calme | Nage, margelle et trois Surfer réels ; finale **24 / 0 confettis** selon mouvement réduit ; **10 / 10** salon, sans répétition au rechargement |
| C — Verre | Livré, `2ad1b2b` | 6 assertions de verre, 18 de vidéo ; défaut 6 Mbit/s conservé | Éco : **none**, **#fffefb** ; Auto rétabli ; MediaRecorder natif **3 / 6 Mbit/s** ; transparence réduite vérifiée |
| D — Toits | Partiel, `db2c2eb` | **76 assertions**, toutes les 72 préexistantes conservées ; pieds **252,660 / 200,600 / 231,100 mm** sur gâteau / soucoupe / thé | Trois appuis réels capturés, p95 **18,1 / 17,7 / 18,0 ms** ; dôme non livré, voir blocage ci-dessous |
| E — Indice de ville | Livré, `b923616` | **46 assertions** ; exception limitée aux indices de décor pendant Incarner | Indice visible avec **transaction-1 ouverte** ; trois défis au clavier, **3 / 3** ville ; p95 **18,0 ms**, médiane **16,7 ms** |
| F — Bilan | Livré, ce commit | Suite CPU complète et contrôle des fichiers protégés | Plans et README actualisés ; cinq recettes historiques rejouées une dernière fois |

Chaque lot A à E a son `npm run check` vert et les cinq recettes historiques vertes dans le sous-dossier `livraison/` de sa recette. Le lot C conserve un premier échec intermittent de l'appui long historique, puis sa reprise inchangée et verte (`--retry-failed`). Le lot B conserve le premier parcours qui choisissait le mochi trop tard ; la recette finale importe la composition en pause et l'incarne dès la reprise. Aucune assertion affaiblie.

- [Joystick](../joystick-2026-10-18/README.md)
- [Bassin et célébration](../defis-bassin-2026-10-18/README.md)
- [Verre et vidéo](../verre-allege-2026-10-18/README.md)
- [Appuis des toits et dôme bloqué](../014-x2-signatures/README.md)
- [Indice pendant Incarner](../014-x4-defis/README.md)

## Blocage restant et périmètre

Le dôme proposé passe 383 assertions de ville et suit le modèle à **1 mm** près, mais fait échouer le défi de tour existant : il attend exactement `town:tower`, tandis que les appuis deviennent `town:tower-dome-*`. **Il faut autoriser `src/services/challenges.ts` au lot D**, pour reconnaître les nouveaux appuis. Ce fichier a été modifié au lot B pour le bassin, mais pas au lot D. Le dôme et la correction proposée sont archivés dans un patch non appliqué ; gâteau et tasse restent livrés avec un produit vert.

Aucun autre fichier hors périmètre n'est nécessaire. Les modèles et leurs générateurs, `town-land.ts`, `lighting.ts`, `environment.ts` et `bake-town.py` sont identiques au point de départ ; `scope.json` le vérifie par empreintes Git, y compris l’absence conservée de `bake-town.py` dans ce worktree. Seul le miroir de données `assets/town/layout.json` suit les nouvelles cotes autorisées, sans réexport de modèle. Aucune installation npm ; le lien `node_modules` reste en place. La planche originale manquante de X3 et la cuisson C1 restent hors de cette reprise.

## Vérification finale

Commandes bornées par Portly, depuis ce worktree, sur le produit final :

```sh
node scripts/verify-015-scope.mjs
npm run check
node scripts/review-012-regressions.mjs http://127.0.0.1:5283/ docs/verification/015-bilan/regressions
```

`check.log` conserve la suite CPU, le build et `verify-dist`. `regressions/results.json` et ses captures conservent les cinq parcours : ergonomie, jouer d'abord, salon/bassin, chimère, vidéo/chimère. Les recettes lancent le Chrome installé avec `channel: 'chrome'`, `headless: false` et WebGPU. Le contrôle de périmètre est dans `scope.json`.

Dernier passage : job Portly `tmp_b65b1a69`, **145 s, code 0**. Les cinq recettes terminent toutes au code 0 : ergonomie 40,38 s, jouer d’abord 14,54 s, salon/bassin 24,25 s, chimère 15,01 s, vidéo/chimère 16,33 s. Ce sont des durées de recette, pas des temps de rendu.

## Limites de mesure

Aucun téléphone physique : le stick est émulé en tactile et la vibration est observée par stub. Les débits vidéo sont les options et propriétés natives, pas le débit moyen variable des fichiers. Les remontées de vague décrivent les trajectoires testées ; la règle ne sépare pas les forces responsables de chaque remontée. Les p95 sont des cadences sur ce Mac, sans gain GPU isolé revendiqué. Aucune nouvelle géométrie ni lumière cuite dans ce tour.
