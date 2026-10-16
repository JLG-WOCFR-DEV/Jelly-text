# Bulles libres — 16 octobre 2026

## Implémenté

Une entrée rapide ou une immersion de la mascotte émet une à trois petites bulles. Elles montent sur l’horloge physique, éclatent sur la surface locale et y déposent une impulsion. Le pool recycle les plus anciennes à 12 instances. Aucun nouveau shader : géométrie et matériau sont empruntés aux bulles internes ; leur propriétaire les libère une seule fois.

Le pool et son compteur déterministe sont inclus dans l’instantané physique, avec un champ optionnel pour les anciens instantanés. Cela conserve une bulle déjà en vol lors d’une restauration ; une simple reconstruction depuis le dernier événement ne le permettrait pas. Aucun champ de composition ni format de scène ne change. Mouvement réduit et qualité Éco désactivent l’effet.

## Vérifié dans le navigateur

Chrome, WebGPU Metal, 1280 × 860, serveur Portly existant : `node scripts/review-dive.mjs` (`tmp_469dbaf1`, succès). La scène de recette utilise le runtime de production avec une hauteur initiale de plongée contrôlée, puis sa vraie physique. Les points pâles devant la mascotte restent volontairement petits :

- [Sortie du corps](01-sortie-du-corps.jpg), [remontée](02-remontee.jpg), [éclatement](03-eclatement.jpg).
- Deux relectures de 2 400 pas chacune : même empreinte SHA-256 `9754df588120eac9183b50f431529d93cb9763871d29eb515d05f693663cdf41`, incluant positions, pool et énergie de l’eau ; trois bulles et trois éclatements.
- [50 retraits et ajouts du bassin](04-cinquante-cycles.jpg), après chauffe des deux sols : compteurs WebGPU constants à 66 géométries, 46 textures, 354 uniform buffers, 4 storage attributes et 1 indirect storage attribute. Aucune erreur navigateur.
- Pause entre les trois captures : les bulles restent fixes.

Données brutes : [review.json](review.json), clip enregistré dans ce répertoire. Ces compteurs vérifient la stabilité des ressources suivies par Three ; ils ne constituent pas une mesure de mémoire du pilote.

## Testé sur CPU

`verify-free-bubbles.ts` : 18 assertions (plafond, recyclage, impulsion unique, restauration, ancienne version, relecture, réduction des mouvements, Éco, cinquante cycles). `verify-gpu-lifecycle.ts` vérifie aussi cinquante cycles, les références partagées et leur libération unique avec les vrais objets Three et des événements de ressources CPU.

`npm run check` complet vert (`tmp_78cda6e3`) : tests, TypeScript, compilation et vérification des URL de la distribution.
