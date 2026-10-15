# Elle lit ce que tu écris · R6

15 octobre 2026, Codex. Suite du plan 008 et de [l’accueil R5](../companion-2026-10-15/README.md).

Dans Ajouter → Texte et Studio → Composition, les mascottes regardent le curseur de saisie. La position suit le texte mesuré avec la police du champ, sa sélection et son défilement. La réaction porte sur le mot au curseur, y compris lorsqu’on corrige au milieu du texte.

Vocabulaire volontairement court, avec capitales, accents et ponctuation acceptés :

| Mot | Réaction |
| --- | --- |
| bonjour | Salut, regard et sourire |
| dodo | Paupières lourdes |
| miam | Bouche ouverte |
| goutte, mochi, nuage, lapin, étoile, fantôme | Joie de la mascotte dont c’est la forme |

Après 2,6 secondes, une réaction revient à l’attention simple ; celle-ci cesse après six secondes sans saisie ou lorsqu’on quitte le champ. À la validation, la mascotte regarde le mot ajouté et incline le haut de sa gelée vers lui, jusqu’à 4 mm, puis se redresse en 2,6 secondes. Le pied reste posé. Cela fonctionne aussi pendant une pause de la physique. Une mascotte tenue, en mouvement ou fusionnée garde la priorité de son geste ; le mouvement réduit coupe l’inclinaison.

« Réactions au texte » dans Réglages → Mascotte désactive le comportement et conserve ce choix dans ce navigateur. L’attention est temporaire : aucun brouillon de saisie n’est mémorisé par ce mécanisme, et les réactions de l’éditeur sont absentes des enregistrements/relectures. Les fichiers exportés gardent uniquement le texte de composition habituel.

Sur mobile, Ajouter occupe au plus 48 % de la hauteur et réserve cette place au cadrage. La mascotte reste visible au-dessus pendant qu’on écrit ; les objets et décors restent accessibles par défilement dans Ajouter.

## Vérification

- `npm run check` via Portly, sources finales (`tmp_2afb5e26`) : suite complète, TypeScript, build et assets.
- `scripts/verify-reading.ts` : vocabulaire, mots entiers, nom propre à chaque forme, curseur au milieu, expiration, priorité des gestes, bouche et regard du véritable contrôleur animé, déformation de la cage sans mutation physique, mouvement réduit et corps tenu.
- Tests UI sur le chrome complet : Ajouter et Studio émettent les signaux ; la composition clavier IME attend la fin de saisie. Le nom de sauvegarde, la recherche de bibliothèque et les coordonnées n’émettent aucun signal. L’interrupteur porte son état accessible.
- Test du shell : la zone Ajouter participe à la réservation du cadrage et sa fermeture libère cette place.
- Navigateur intégré, 1084 × 1228 : « miam » → bouche à 0,90 ; « dodo » → paupières à 0,18 ; « bonjour » → salut ; « goutte » → joie. Les captures attendent la transition effective du visage.
- Validation de « A » dans une scène en pause : inclinaison au milieu de son cycle, puis retour à la forme de repos. La lettre reste en l’air puisque la physique est en pause.
- Réactions coupées, rechargement réel, saisie de « miam » → aucun signal de lecture ; réactivation vérifiée.
- 390 × 844, forme Lapin, saisie de « lapin » → joie. Le canvas se termine à y = 422,89 et Ajouter commence à cette même position : aucune superposition. Tous les contrôles restent accessibles par défilement. Pas de qualification sur téléphone réel ni de clavier logiciel : cela reste R8.
- Aucune erreur console pendant la recette. Le plancher en bois PBR reste visible dans le salon.

![Miam pendant la saisie](miam.jpg)

![Dodo pendant la saisie](dodo.jpg)

![Inclinaison à la validation](validation.jpg)

![Retour au repos](apres.jpg)

![Lecture et mascotte visibles ensemble en taille mobile](mobile-lapin.jpg)
