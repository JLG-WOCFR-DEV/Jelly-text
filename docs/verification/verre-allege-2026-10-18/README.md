# Verre allégé — lot C livré, 18 octobre 2026

## Historique du blocage (tour précédent)

### Implémenté

Aucune modification du produit. **Bloqué : `startVideoRecording` n'accepte pas `videoBitsPerSecond` et configure toujours le MediaRecorder à 6 Mbit/s.** L'option requise pour passer à 3 Mbit/s en Éco manque. `src/services/video.ts` est en lecture seule ; le lot demande explicitement de s'arrêter si l'option manque. Le mode CSS et l'attribut `data-glass` ne sont donc pas livrés, et aucun contournement de MediaRecorder n'est installé.

Pour débloquer, il faut autoriser l'option dans `src/services/video.ts`, puis son passage depuis `src/ui/video-panel.ts` (également hors des fichiers du lot 4). Le petit module `glassMode` et son test ne sont pas créés, le lot étant arrêté à cette condition préalable.

### Vérifié dans le navigateur

`node scripts/review-glass-lite.mjs http://127.0.0.1:5282/`, Chrome installé et visible. Réglages → Décor → Qualité → Éco ; capture et lecture du `backdrop-filter` actuel. Puis retour à Auto, vérifié et capturé. Le rapport indique `glassLiteImplemented: false` ; le flou conservé en Éco est une preuve du produit non modifié, pas une acceptation du mode allégé.

Les cinq recettes historiques sont rejouées dans `regressions/`.

### Testé sur CPU

`verify-glass-lite-readiness.mjs` utilise le vrai service vidéo et un faux MediaRecorder. Une demande de 3 000 000 bit/s est ignorée : le constructeur reçoit **6 000 000 bit/s**. Le flux est fermé après l'arrêt. Rapport `cpu.json`. Aucun changement du service ni dépendance. Le `check` complet doit rester vert avant commit ; journal `check.log`.

### Mesures et limites

Le débit indiqué est l'option configurée, pas le débit moyen variable du fichier encodé. La recette contient un échantillon de cadence sur ce Mac. Aucun gain de rendu n'est revendiqué : le verre allégé est absent. Aucun téléphone physique ni comparaison GPU isolée.

Le `check` final est vert (59 s, build 3,10 s). En Éco, la barre garde `blur(20px) saturate(1.7)` et `rgba(255, 254, 250, 0.76)` ; `data-glass` est absent. Auto est rétabli. Cadence après retour à Auto, sur 2.01 s : 60.3 i/s, médiane 16.7 ms, p95 18.6 ms.

Les cinq recettes historiques finales sont vertes (`regressions/results.json`). Les captures finales montrent aussi le sélecteur de qualité.


## Livraison après autorisation du service vidéo

### Implémenté

Le runtime synchronise `data-glass="lite"` avec la **qualité résolue** Éco, y compris en Auto, et retire l'attribut dans les autres profils. Il ne réécrit que lors d'un changement. Toutes les surfaces en verre perdent leur flou et prennent les teintes opaques `#fffefb` ; reflet, liseré et ombres restent. La préférence système de transparence réduite supprime également le flou.

`startVideoRecording` accepte `videoBitsPerSecond` et garde exactement **6 Mbit/s** si l'option est absente. Le panneau transmet **3 Mbit/s** lorsque le verre suit Éco ; aucun champ de composition ni dépendance ajouté.

### Vérifié dans le navigateur

`node scripts/review-glass-lite.mjs http://127.0.0.1:5283/ docs/verification/verre-allege-2026-10-18/livraison` : Chrome installé, visible, WebGPU. Décor → Qualité → Éco : barre et huit familles de surfaces montées opaques, `backdrop-filter: none`, teinte **rgb(255, 254, 251)**, bord **1 px** et ombres conservées. Retour Auto : attribut retiré, **blur(20px) saturate(1.7)** rétabli. La transparence réduite est vérifiée par émulation CDP, puis retirée.

Deux vraies vidéos de 2,1 s sont enregistrées et ouvertes dans la feuille de partage. Un sous-type du MediaRecorder natif relève ses options sans changer son encodage : débit demandé **et propriété native** à **3 000 000 bit/s** en Éco, puis **6 000 000 bit/s** en Auto. Captures examinées, rapport `livraison/review.json`.

### Testé sur CPU

`verify-glass-lite` : **6 assertions**, profils explicites, Auto résolu Éco, vraie adaptation après fenêtres lentes, remise à Auto. `verify-video` : **18 assertions**, dont défaut 6 Mbit/s, option 3 Mbit/s et valeur explicite 4 Mbit/s inchangée, avec arrêt des flux. Le diagnostic de préparation est devenu positif (`livraison/cpu.log`). `npm run check` complet vert (`livraison/check.log`) ; cinq recettes historiques vertes dans `livraison/regressions/`.

La première tentative historique Jouer d’abord a manqué l’état `lift` après un lancer. Rejouée seule, sans modification du test ni du produit, elle passe en 14,8 s. Les deux tentatives et leurs captures restent dans `livraison/regressions/` (`results.json`, `retry-2/`).

### Limites

Les débits sont ceux configurés et exposés par le navigateur, pas une moyenne calculée sur les fichiers à débit variable. Aucun gain GPU isolé ni essai sur téléphone physique revendiqué. Aucun fichier hors périmètre requis.
