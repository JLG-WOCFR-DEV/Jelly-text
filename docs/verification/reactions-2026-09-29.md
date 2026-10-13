# Réactions du visage

29 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Pas de commit. Le rythme des paupières n’a pas changé. Le gel non plus.

La page est servie par Portly, Jelly Text/dev, `http://127.0.0.1:5273`. Chrome headless, canal `chrome`, WebGPU, profil temporaire. Gros plan 1280×720, puis 390×844 pour l’impact et la joie. Studio 1280×720.

## Ce qui se voit au gros plan

`/scripts/review-mascot.html` pilote le même contrôleur que l’application. Le menu Réaction pose le corps : prise étirée, vitesse verticale, compression d’impact, puis relâchement. Repos laisse le clignement déjà qualifié tel quel.

| Pose | `situation` | Lecture |
|---|---|---|
| Repos | `rest` | Yeux ouverts, pupilles, sourire doux |
| Effort | `grab` | Yeux plissés, pupilles encore là, bouche ouverte, sourcils bas |
| Décollage | `lift` | Yeux grands, sourcils hauts, petite bouche ouverte |
| Impact | `impact` | Corps aplati, deux arcs, plus de pupille, bouche fermée |
| Joie | `joy` | Sourire marqué, yeux ouverts |

La chaîne lente passe dans l’ordre `rest`, `grab` (0,42 s), `lift` (1,15 s), `impact` (1,48 s), `joy` (1,87 s). Aucune erreur de page. 32 bulles, surface lisse.

À 390×844, l’impact garde les arcs fermés et la joie garde le sourire. Ce cadre n’est pas un téléphone.

## Studio

Scène Mascotte, lecture reprise, outil Malaxer. Une prise réelle : `grabbing` 1, visage `grab`, bouche ouverte. Après le relâchement, le visage enchaîne `joy`, `impact`, `joy`, puis `curious` une fois posé. L’impact du studio montre les arcs fermés sur le bois. La joie montre le sourire. Ce lancer n’a pas affiché le décollage : la vitesse verticale n’a pas franchi le seuil pendant les échantillons. Le gros plan le montre quand cette vitesse est là.

Médiane 16,7 ms, p95 16,8 ms, 32 bulles, un personnage, pause 0 à la fin. `bodyEvent` `settled`.

## Limites

Téléphone physique et lecteur d’écran : non faits. Une seule prise dans le studio, pas une série de trente : les trente cycles CPU restent ceux de la recette du 25 septembre. Ce n’est pas une certification.
