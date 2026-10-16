# Escalade et course — 16 octobre 2026

Lot 0 du [plan 009](../../../plans/009-ameliorations-codex.md). Serveur Portly `Jelly Text/dev`, port 5273. Recette reproductible : `node scripts/review-climb.mjs http://127.0.0.1:5273/` dans une tâche temporaire Portly. Chrome, WebGPU, 1280 × 860.

## Implémenté

Le contrôle existant est conservé : Maj et le bouton Courir multiplient la vitesse cible par deux ; l’adhérence aux murs, blocs et poteaux suit le pas physique. Une direction relâchée garde l’appui ; reculer ou sauter le libère. Les rampes, l’eau et une adhérence ≤ 0,05 interdisent l’escalade. Les murs et la fenêtre encastrée n’existent physiquement que dans le salon. Le rendu des ombres utilise les accessoires visibles, sans projeter les collisions des murs sous les gelées.

Quatre corrections ciblées ont été nécessaires pendant la qualification :

- Perdre le focus quittait les touches sans libérer l’accroche. `PlayInput` appelle désormais la sortie d’Explorer à la perte de focus. Régression rouge : tâche Portly `tmp_d74c5805`.
- Après cinq secondes de repos, le compteur de sommeil annulait chaque petite accélération. Une commande de déplacement ou de saut remet ce compteur à zéro. Régression rouge : `tmp_2ecc2e6e` ; puis 42 assertions vertes.
- Le suivi vertical restait centré à 35 % de la hauteur, avec un cadrage portrait trop proche pour le saut. Il suit désormais toute la hauteur, avec une distance minimale de 0,5 m en promenade. Régression rouge : `tmp_a7bce787`.
- À moins de 1e-7 ms de la fin, la tolérance du lecteur pouvait garder `complete` faux. La dernière avance s’aligne désormais exactement sur sa cible. Régression rouge : `tmp_32c7c044` ; ni le pas physique ni le format des clips ne changent.

Les fichiers mascotte déjà modifiés sont livrés tels quels ; les expressions, l’humeur et les sons n’ont pas été réécrits.

## Vérifié dans le navigateur

Les gestes de marche, course, saut, pause et sortie passent par les commandes réelles de l’interface. Les positions de départ sont des scènes de recette, servies par le même runtime que l’application.

- Salon : montée, maintien sans touche, pause figée, saut vers l’extérieur, Échap puis gravité.
- Bloc : montée du côté, passage du rebord et appui sur le dessus sans accroche résiduelle.
- Poteau et Passage étroit ; la composition sans salon ne possède aucun mur invisible.
- Rampe, bassin et matériau d’adhérence 0,05 : aucune accroche.
- Course au clavier et via Courir : état `running` transmis au corps, distances comparées sur 0,8 seconde de physique, indépendamment du délai de capture.
- Clip d’au moins 10 secondes enregistré par l’interface, avec course, escalade et saut mural, puis relu deux fois. La sonde de recette observe les positions après les pas du moteur ; le rapport contient les trajectoires et leur écart maximal.

Les valeurs et erreurs sont dans [review.json](review.json), le clip dans [course-escalade.jelly-clip.json](course-escalade.jelly-clip.json).

![Montée du mur](01-mur-montee.jpg)

![Saut mural](02-saut-mural.jpg)

![Appui après le rebord](04-rebord.jpg)

![Passage étroit](06-passage-etroit.jpg)

## Testé sur CPU et limites de la recette

`verify-mascot-control` couvre 42 assertions : réveil après repos, maintien, déplacement sur le mur, recul, saut mural avec délai de réaccroche, suppression du support, sommet du bloc, poteau, salon, pause, exclusions, anciens instantanés sans les trois champs de contrôle, clips v1 sans `running`, changement de vitesse et libération enregistrés. Le véritable accumulateur de `HybridEngine` et `ReplayClock` donnent la même trajectoire à 30, 60 et 120 Hz à 1e-6 près.

`verify-input` fait passer un véritable événement `blur` par les écouteurs de production ; le même événement est injecté dans Chrome pour vérifier le raccord au runtime. Le changement d’onglet automatisé n’a pas retiré le focus dans cette session : cette action native n’est donc pas annoncée comme qualifiée. `review-climb-interruption.mjs` simule explicitement `document.hidden` et `visibilitychange` dans Chrome : l’accroche est libérée, l’outil revient à Déplacer et la gravité reprend ([interruption.json](interruption.json), Portly `tmp_edc62999`).

`npm run check` **vert** : Portly `tmp_c1f53cb5` (tests, TypeScript, build et contrôle de `dist/`). Recette finale **verte** : `tmp_1e3092e9`, aucune erreur navigateur. Marche sur 0,8 s : 0,033686 m ; course clavier : 0,067691 m ; Courir du pavé : 0,067759 m. Deux relectures : 2 400 échantillons chacune, écart maximal **0** (seuil 1e-6).

Les captures ont été inspectées : montée et rebord lisibles, mascotte entière au saut, commandes accessibles sans débordement. Aucune mesure mobile et aucune écoute. La publication GPT Sites demandée pendant la recette est traitée séparément.
