# Humeur persistante et accueil · R5

15 octobre 2026, Codex. Suite du plan 008.

Chaque mascotte conserve son humeur et sa dernière visite dans ce navigateur. Une identité opaque suit la mascotte dans sa composition, même après un changement de forme ; une duplication reçoit une identité distincte. Les anciennes scènes sont adoptées de façon déterministe. L’historique et les dates restent dans une clé locale séparée du fichier de scène.

Au retour, elle adresse un regard et un sourire. Après quatre heures, elle bâille deux secondes, puis sourit. Le soir (20 h–6 h locales), son énergie descend plus vite au repos ; la houle et les caresses gardent leur comportement. « Accueil au retour » se coupe dans Réglages → Mascotte. Sauvegarde toutes les cinq secondes de présence, à la sortie et avant de quitter une scène ; un stockage bloqué ou corrompu ne bloque pas le jeu.

La mémoire et l’heure locale sont consultées uniquement dans la session interactive. Les relectures démarrent neutres, utilisent leur horloge de simulation et restituent l’instantané d’humeur à la sortie. L’accueil peut se terminer pendant une pause de la physique ; la respiration et l’évolution de l’humeur restent suspendues.

## Recette

- `npm run check` via Portly (`tmp_92e360fa`) : réussi, y compris la physique de l’eau, TypeScript, le build et les assets.
- `scripts/verify-companions.ts` : courte/longue absence, deux mascottes indépendantes, stockage bloqué/corrompu, heure locale, identité après sauvegarde/duplication/historique, restitution exacte d’un instantané et priorité des gestes sur l’accueil.
- Navigateur intégré, 1084 × 1228 : scène Mascotte, rechargement réel → `data-welcome="hello"`, puis `data-face="joy"`. Plancher en bois texturé visible. Aucune erreur console.
- Désactivation, rechargement → accueil vide ; réactivation possible depuis le panneau.
- Fenêtre 390 × 844 : panneau utilisable et interrupteur accessible par défilement. Vérification responsive, pas qualification sur téléphone réel.
- Longue absence simulée dans les tests CPU, sans modifier l’horloge ni le stockage du navigateur de l’utilisateur.

La digestion quotidienne facultative n’est pas activée : les lettres avalées restent conservées dans la composition.

![Sourire au retour sur le plancher](retour.jpg)

![Réglage en taille mobile](mobile.jpg)
