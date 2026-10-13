# Formes de personnages — 12 octobre 2026

Ajout de Mochi, Nuage, Lapin, Étoile et Petit fantôme, conformément au choix de l’utilisateur. La Goutte existante reste disponible ; aucun Haricot n’est proposé.

Les formes se choisissent dans **Ajouter → Forme du personnage**, ou se modifient dans le panneau **Mascotte**. La scène **Petite famille** présente les cinq nouveautés. Chaque profil partage sa géométrie entre le champ CPU, le champ GPU et la peau, avec adaptation du visage, des bulles et des contacts. Le choix est conservé par la sauvegarde, l’export, la duplication, l’historique et le replay.

Vérification :

- `npm run check`, job Portly `tmp_28251093` : succès, y compris compilation et distribution.
- `test:shapes` : 15 166 assertions sur les profils, les surfaces déformées, les bulles, le visage, la sérialisation et les commandes.
- WebGPU natif : 37 cas réussis, couvrant les cinq formes au repos, déformées et en fusion avec une lettre. Rapport dans `gpu-field.json`.
- Parcours natif : ajout d’un Lapin, changement en Petit fantôme, puis annulation des deux commandes. Capture dans `edit-shape.jpg`.
- Deux passes visuelles sur ordinateur et mobile ; silhouette du fantôme affinée entre les passes. Captures finales `desktop-family.jpg` et `mobile-family.jpg`.
- Mobile 390 × 844 : aucune largeur débordante. Console : aucune erreur ni aucun avertissement. Mesures dans `evidence.json`.

L’onglet utilisateur reste sur **Petite famille**, avec la simulation en pause et la taille de fenêtre habituelle restaurée.
