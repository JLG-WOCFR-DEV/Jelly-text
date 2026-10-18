# Verre allégé — lot 4 bloqué, 18 octobre 2026

## Implémenté

Aucune modification du produit. **Bloqué : `startVideoRecording` n'accepte pas `videoBitsPerSecond` et configure toujours le MediaRecorder à 6 Mbit/s.** L'option requise pour passer à 3 Mbit/s en Éco manque. `src/services/video.ts` est en lecture seule ; le lot demande explicitement de s'arrêter si l'option manque. Le mode CSS et l'attribut `data-glass` ne sont donc pas livrés, et aucun contournement de MediaRecorder n'est installé.

Pour débloquer, il faut autoriser l'option dans `src/services/video.ts`, puis son passage depuis `src/ui/video-panel.ts` (également hors des fichiers du lot 4). Le petit module `glassMode` et son test ne sont pas créés, le lot étant arrêté à cette condition préalable.

## Vérifié dans le navigateur

`node scripts/review-glass-lite.mjs http://127.0.0.1:5282/`, Chrome installé et visible. Réglages → Décor → Qualité → Éco ; capture et lecture du `backdrop-filter` actuel. Puis retour à Auto, vérifié et capturé. Le rapport indique `glassLiteImplemented: false` ; le flou conservé en Éco est une preuve du produit non modifié, pas une acceptation du mode allégé.

Les cinq recettes historiques sont rejouées dans `regressions/`.

## Testé sur CPU

`verify-glass-lite-readiness.mjs` utilise le vrai service vidéo et un faux MediaRecorder. Une demande de 3 000 000 bit/s est ignorée : le constructeur reçoit **6 000 000 bit/s**. Le flux est fermé après l'arrêt. Rapport `cpu.json`. Aucun changement du service ni dépendance. Le `check` complet doit rester vert avant commit ; journal `check.log`.

## Mesures et limites

Le débit indiqué est l'option configurée, pas le débit moyen variable du fichier encodé. La recette contient un échantillon de cadence sur ce Mac. Aucun gain de rendu n'est revendiqué : le verre allégé est absent. Aucun téléphone physique ni comparaison GPU isolée.

Le `check` final est vert (59 s, build 3,10 s). En Éco, la barre garde `blur(20px) saturate(1.7)` et `rgba(255, 254, 250, 0.76)` ; `data-glass` est absent. Auto est rétabli. Cadence après retour à Auto, sur 2.01 s : 60.3 i/s, médiane 16.7 ms, p95 18.6 ms.

Les cinq recettes historiques finales sont vertes (`regressions/results.json`). Les captures finales montrent aussi le sélecteur de qualité.
