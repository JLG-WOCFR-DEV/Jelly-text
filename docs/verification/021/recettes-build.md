# Recettes du village sur un build HTTPS

25 novembre 2026. Branche `opus/021-recettes-build`, depuis `beta/0.1` (`b8a25a3`). Aucun fichier du jeu ne change : l'artefact qualifié reste celui de `beta/0.1`.

La qualification du 24 novembre a donné 31/36 sur `--set village`. Les cinq rouges venaient des recettes ou du banc.

| Recette | Cause | Correction |
| --- | --- | --- |
| `village-sky` | La bande mesurée recouvrait le bouton Sucrophone | Bande de 340 px au lieu de 480, à gauche du bouton |
| `village-icons` | Noms de fichiers sans empreinte ; studio d'icônes absent du build | L'image servie est comparée octet pour octet à la source. Plus strict qu'un nom |
| `village-activities` | Le client HTTP de Node refusait le certificat local | L'image est lue par la page, même comparaison |
| `village-pockets` | Import de `/src/ui/tool-wheel.ts` | Contrôle conservé en dev ; sur un build, le rapport l'inscrit dans `unchecked` |
| `village-hand` | Crochet `swingTool` réservé à `import.meta.env.DEV` | Gestes conservés en dev ; sur un build, inscrits dans `unchecked` |

`village-performance` mesure maintenant la page du jeu et non l'éditeur, comme le demande le plan 021. `JELLY_QUAL_CHANNEL` choisit un autre navigateur installé. `scripts/review-https.sh` fait accepter à Chrome le seul certificat local :

```sh
zsh scripts/review-https.sh node scripts/run-recettes.mjs https://127.0.0.1:5274/ --set village
```

## Vérifié

- Les cinq recettes passent sur le build HTTPS et sur le serveur de dev. `village-icons` a échoué une fois sur chacun par une erreur de cette correction (planche ouverte dans un document-image), puis 2/2 sur chacun.
- Témoin négatif : avec l'image de référence du sucre remplacée sur disque par celle de la canne, `village-icons` échoue sur « sugar: its own portrait is used ».
- Planche des 157 portraits regardée.

## Non couvert

- La suite `--set village` complète n'a pas été relancée.
- `village-performance` n'a pas été relancée : GPU entre 45 et 71 % pendant la passe. La mesure sur la page du jeu date de la qualification.
- Les gestes du filet, de la pelle et de l'arrosoir restent vérifiés en dev seulement.
- Hors de la zone Opus : `scripts/review-*.mjs` et le kit appartiennent à Codex. Non relu.
