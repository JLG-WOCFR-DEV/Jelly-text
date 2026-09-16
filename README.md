# Jelly Text

Playground WebGPU de caractères en gelée. TypeScript, Vite et Three.js r185, sans framework UI.

## Lancer et vérifier

Utiliser Portly conformément à `AGENTS.md`. Commencer par `portly status`, réutiliser un serveur sain, sinon créer un serveur géré. Pour une prévisualisation temporaire :

```sh
portly temp 'npm run dev -- --port 5274' --name jelly-preview --path /Volumes/Dev/Code/Jelly-text --port 5274 --timeout 180m
```

Prévisualisation du build compilé (HTTP, puis HTTPS auto-signé, autre port que le serveur de développement) :

```sh
npm run build
job_id="$(portly temp 'npm run preview' --name jelly-preview --path /Volumes/Dev/Code/Jelly-text --port 5274 --timeout 30m)"
portly wait "$job_id"
```

```sh
job_id="$(portly temp 'npm run preview:https' --name jelly-preview-https --path /Volumes/Dev/Code/Jelly-text --port 5275 --timeout 30m)"
portly wait "$job_id"
```

Le dossier `dist/` se sert tel quel (chemins relatifs). Aucune publication tant que le lot 5 n’a pas refermé la porte de sortie.

Vérification complète bornée :

```sh
job_id="$(portly temp 'npm run check' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
portly wait "$job_id"
```

`check` exécute les tests de SDF, topologie, briques, physique, saisie, contrats, services, laboratoire, capture, états UI, intégration physique et cycle de vie des ressources Three.js, puis TypeScript et le build de production. Les tests CPU ne remplacent pas la qualification GPU accessible dans **Réglages → Mesures → Vérifier le calcul GPU**.

## Utilisation

- La barre centrée en haut regroupe annuler/rétablir, Déplacer/Malaxer, cadrage, pause, aide et réglages.
- **Ajouter → Texte** permet de saisir puis valider un texte. **Goutte** et **Mascotte** ajoutent des objets ; la mascotte sourit et cligne des yeux.
- **Déplacer** positionne un objet par glisser-déposer, même en pause. **Malaxer** étire sa gelée pendant la simulation. Maj-clic permet une sélection multiple ; cliquer le fond désélectionne. Un déplacement complet s’annule en une seule étape.
- La couleur et les réglages visent la sélection ; sans sélection, ils règlent les prochains objets.
- Échap annule un geste ou ferme le panneau. Retour arrière supprime une sélection, sinon la dernière lettre ; dans un champ, il reste une édition normale.
- Les commandes de Studio éditent un brouillon, sauvegardent localement et exportent la composition ou une image PNG.
- Le laboratoire se choisit explicitement dans Lumière → Moteur. Trois objets maximum, sans mascotte, recettes Gelée/Sirop, domaine borné ; les recettes personnalisées doivent être remplacées explicitement avant le lancement.
- L’enregistrement repart de la composition initiale. La lecture et la capture utilisent les gestes horodatés. Le premier format d’animation est une archive de PNG et son manifeste, limitée à 256 Mio. Aucun encodeur vidéo ou fond transparent n’est annoncé.

## Architecture et transmission

- [Contrat public et exemples](docs/contracts.md)
- [Lots UI bornés pour Grok](docs/grok/README.md)
- [Mécanique hybride et limites](docs/hybrid-physics.md)
- [Mesures, comparaison et capture](docs/diagnostics.md)
- [Laboratoire volumétrique](docs/laboratory.md)
- [État de livraison et qualification](docs/implementation.md)
- [Qualité des caractères et vérifications CPU/WebGPU](docs/verification/glyph-quality.md)

L’interface passe par `src/app/index.ts`. Le runtime et les moteurs conservent la propriété de la physique, des shaders, des ressources GPU et des transactions. L’interface de référence permet de vérifier ces services ; les lots de finition Grok restent séparés.
