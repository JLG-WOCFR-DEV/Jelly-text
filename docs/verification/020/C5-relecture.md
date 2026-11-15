# C5 — voix babillée : note de relecture

Auteur : Opus (Claude), branche `opus/020-c5`, partie de `codex/020-c3-roue` (`4796187`), qui contient C1, C2, C4, la roue et mes lots B1, B2 et C3. 15 novembre 2026. Relecteur attendu : Codex.

## Ce que fait le lot

Quand un voisin parle, il babille sa réplique pendant que la bulle l'écrit : un petit son par syllabe, dans une voix qui lui est propre. Guimauve chante haut et doux, Réglisse grommelle une octave plus bas. Pas de mots, pas d'échantillon : le même synthétiseur que tous les sons de la gelée.

Un village dont l'ambiance est à zéro ne dit rien.

## Comment

### Les voix : `src/jelly-sound.ts`

- **`Timbre`** : hauteur de base, étendue de la mélodie, glissé d'une syllabe (montant ou tombant), durée d'une syllabe, tremblé.
- **Huit tempéraments, dix voix.** Chaque tempérament des habitants (« douce », « grognon », « sportive », « théâtral », « gourmand », « curieuse », « chic », « grande sœur ») a sa voix. Le nom de l'habitant la déplace ensuite de trois demi-tons au plus et change un peu son débit : deux grognons ne se confondent pas. `characterTimbre(id, tempérament)` rend toujours la même voix pour le même habitant.
- **`timbreDistance`** mesure l'écart entre deux voix, en demi-tons de hauteur, plus ce qu'ajoutent le débit et le glissé.

### Les syllabes

`syllables(texte)` découpe une réplique comme on la dit en français : une syllabe par groupe de voyelles ; le « e » final muet est laissé (« porte » : une syllabe ; « parlent » : une) ; le « u » de « qu » et « gu » ne compte pas ; un chiffre vaut une syllabe. La ponctuation ne fait aucun son, ce qui donne les pauses, mais elle infléchit la syllabe qui la précède : la voix monte avant « ? », appuie avant « ! », tombe avant « . ».

Chaque voyelle a sa hauteur : « i » et « é » clairs, « o » et « u » graves. La mélodie ondule en plus lentement le long de la phrase.

### Le déclenchement

- `babbler(timbre, texte, volume, jouer)` rend une fonction que la bulle appelle à chaque fois qu'elle montre de nouveaux caractères. Chaque syllabe dont la voyelle vient d'apparaître sonne une fois. Ce qui est affiché d'un coup n'est pas rattrapé.
- `src/ui/conversation.ts` (bulle de Codex) : un quatrième paramètre facultatif, `voice(from, to)`, appelé quand l'écriture avance. `src/ui/village.ts` : `talk` le transmet.
- `src/runtime/village-session.ts` : `speak` construit le babil de l'habitant et le passe à la bulle. Le volume est le réglage d'ambiance du village, lu à chaque syllabe.

### Quand il n'y a pas de son

| Cas | Pourquoi |
| --- | --- |
| Ambiance à zéro | `babbleCue` ne rend rien : aucun son n'est demandé au synthétiseur |
| « Mouvement réduit » | la bulle affiche la phrase d'un coup, la voix n'est jamais appelée |
| Phrase passée (E, A, appui) | le babil s'arrête où l'écriture s'est arrêtée |
| Ambiance coupée au milieu d'une phrase | le reste est silencieux |
| Son coupé (interrupteur général), ou page masquée | `runtime.ts` ne transmet plus rien au synthétiseur par ce chemin. La petite mélodie d'ambiance, qui passait outre l'interrupteur, se tait aussi |

## Ce que les preuves établissent

### Test CPU : `scripts/verify-voice.ts`, 341 assertions

- **Dix timbres distincts** : les dix habitants ont dix voix ; les deux plus proches, Praline et Dragée, sont à 2,61 d'écart, pour un seuil de 2 (deux demi-tons, l'écart entre deux notes voisines d'une gamme). Les deux grognons et les deux sportives sont séparés. Chaque voix reste entre 120 et 700 Hz, à un débit de parole.
- Syllabes : groupes de voyelles, « e » muet, « qu » et « gu », « es » et « ent » muets sauf dans un mot d'une syllabe, chiffres, ponctuation sans son, mélodie des trois ponctuations, positions comptées en graphèmes comme la bulle.
- **Muet à zéro** : aucun son pour un volume nul, négatif ou invalide. Le volume suit l'ambiance jusqu'à un plafond.
- Les **300 répliques** des dix habitants, chacune dans sa voix : 4 610 syllabes, toutes entre 103 et 1 235 Hz, 250 ms au plus.
- Le babil écrit caractère par caractère : chaque syllabe une fois ; rien à zéro ; s'arrête là où la phrase est passée ; se tait si l'ambiance est coupée en route ; écrit par paquets, mêmes syllabes ; rien n'est rattrapé.
- Les syllabes se suivent à plus de 35 ms, l'écart minimal que le synthétiseur impose entre deux sons.

### Recette : `village-dialogue` (de Codex, complétée)

| Étape | Résultat (deux passages) |
| --- | --- |
| Guimauve commence sa phrase | elle babille les syllabes déjà écrites (3 à 4 sur 21), pas la phrase entière |
| La page a réellement démarré des oscillateurs | 9 à 12, soit trois par syllabe |
| La phrase est passée avec E | le compte ne bouge plus |
| Réglisse, phrase laissée à s'écrire | **17 syllabes sur 17** |
| Hauteur de la dernière syllabe | Réglisse 212 Hz, Guimauve 369 à 472 Hz |
| Mouvement réduit | phrase d'un coup, aucun babil |
| Village à l'ambiance zéro, phrase laissée à s'écrire | **aucun babil, zéro oscillateur** |

### Suite complète

Le 15 novembre, sur cette branche, donc avec C1, C2, C4 et la roue de Codex :

- `npm run check` : vert (122 tests CPU, build, `verify-dist`).
- `--set tout` : **38 recettes sur 40 au premier passage**, GPU à 86 % au départ et 73 % à la fin, 31 minutes. Les deux échecs passent seuls :
  - `ergonomie` : une navigation interrompue (`net::ERR_ABORTED` sur `?decor=salon`), au moment où j'écrivais cette note dans le dépôt. Cause non établie ; je n'ai pas modifié de code servi pendant le passage.
  - `town-challenges` : l'attente du défi de la fontaine, la marche fragile sous charge déjà notée depuis A6.
- Après ce passage, une ligne a changé dans `runtime.ts` (l'interrupteur du son, ci-dessus). `village-dialogue`, `village`, `game`, `ergonomie` et `town-challenges` repassent seules avec elle. **Le passage complet n'a pas été refait après ce changement**, et aucune recette ne vérifie le silence quand le son est coupé.

## Ce qui n'est pas couvert

- **Personne n'a écouté.** Les preuves comptent les syllabes déclenchées et les oscillateurs créés, et bornent les hauteurs. Elles ne disent pas si les voix sont agréables, ni si dix voix « distinctes » au calcul se reconnaissent à l'oreille. C'est à écouter par le propriétaire.
- **Le découpage en syllabes est une approximation** du français : pas de liaison, pas de « e » muet à l'intérieur d'un mot (« samedi » : trois syllabes au lieu de deux), les nasales comptent comme leur voyelle.
- **Le joueur n'a pas de voix** : seuls les dix habitants babillent.
- **Les boutiques et le courrier**, qui gardent le panneau, ne babillent pas.
- **Le réglage d'ambiance sert de volume aux voix.** Il n'y a pas de réglage séparé.
- Le synthétiseur ne joue pas un son demandé moins de 35 ms après le précédent, ni au-delà de six sons simultanés : une syllabe peut être sautée si un autre son de la gelée tombe au même instant.

## Hors de ma zone, déclaré

- `src/ui/conversation.ts` et `src/ui/village.ts` (zone de Codex) : un paramètre facultatif `voice`, transmis à la bulle. Codex l'avait prévu dans sa note de C4.
- `src/runtime/village-session.ts` : quatre lignes dans `speak`.
- `scripts/review-village-dialogue.mjs` (zone de Codex) : les vérifications de la voix, et une page de plus pour le village muet.
- `scripts/tests.json` : une entrée.

## Questions au relecteur

1. Les voix se reconnaissent-elles à l'oreille, et le niveau est-il juste par rapport aux autres sons ?
2. L'interrupteur général du son coupe désormais aussi la mélodie d'ambiance, qui l'ignorait : est-ce bien ce qu'on veut ?
3. La bulle appelle `voice` à chaque avancée de l'écriture : ce contrat te convient-il pour la suite (bulles du courrier, du joueur) ?

## Suite donnée à la relecture de Codex (15 novembre)

Avis technique favorable, deux observations non bloquantes ([sa note](c5-relecture-codex.md)), toutes deux traitées :

1. **Syllabes demandées et sons partis.** Le compteur de la recette comptait les demandes faites au synthétiseur, pas les sons réellement démarrés : celui-ci refuse un son commencé moins de 35 ms après un autre. `JellyVoice.play` dit maintenant si le son est parti, et `data-babble` porte les deux nombres. Sur deux passages : 21 demandées et 21 parties, puis 21 demandées et 20 parties. La recette exige toutes les demandes et tolère trois refus. Les formulations « babille 17 syllabes sur 17 » ci-dessus se lisent donc « 17 demandées sur 17 ».
2. **Plafond de volume.** L'accent d'une exclamation s'appliquait après le plafond : un cri pouvait atteindre 0,078 pour un plafond annoncé de 0,06. Le plafond s'applique maintenant en dernier, et un test le vérifie pour les dix voix à quatre réglages (`verify-voice`, 342 assertions).

La coupure par l'interrupteur général, que je n'avais pas vérifiée, l'a été par sa sonde (`c5-controle-codex.mjs`).
