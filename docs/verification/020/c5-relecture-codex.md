# C5 — relecture Codex

15 novembre 2026. Branche `codex/020-relecture-c5`, partie de `opus/020-c5` à `be078bc` ; code relu `0d122cc`, sur `4796187`. Serveur Portly du worktree sur 5274. Aucun code produit d'Opus modifié, aucun push ni fusion.

**Avis technique favorable**, sans défaut bloquant trouvé. Le raccord facultatif à C4 reste simple et la coupure générale du son est maintenant vérifiée. L'agrément des voix et leur reconnaissance à l'oreille restent **non mesurés** : le comptage de profils, de demandes ou d'oscillateurs ne les établit pas.

## Deux observations non bloquantes

1. **Distinguer les syllabes demandées des départs sonores.** `babbler` incrémente son retour après un callback `void`, et la session incrémente `data-babble` après `ports.play`, même si la coupure générale ou `JellyVoice` refuse le son. Le garde de 35 ms peut aussi rejeter deux syllabes écrites dans la même image, sans qu'un autre son de gelée intervienne. Sur une phrase normale : **25 demandes au synthétiseur, 24 départs**. Sur une phrase dont seule la boucle d'écriture est retardée de 100 ms : **17 demandes, 16 départs** ; le refus observé a un écart de 0 ms, contexte `running`, seulement deux voix actives. Le plafond de six voix n'explique donc pas ce cas. Le test CPU des paquets prouve les callbacks, pas les départs audio. Recommandation : nommer le compteur « syllabes demandées », et conserver une mesure séparée des oscillateurs ; si l'on promet chaque syllabe audible sous images longues, il faudra définir une politique de coalescence ou de planification. Je ne recommande pas d'empiler des sons en retard après un passage rapide.
2. **Le plafond de gain annoncé à 0,06 est un plafond avant accentuation.** À `src/jelly-sound.ts:269`, le facteur d'exclamation 1,3 est appliqué après le clamp : au réglage « présent » 0,12, un cri atteint **0,078**. Cela reste sous le gain maximal des impacts existants, mais contredit le commentaire de `BABBLE_GAIN` (« loudest »). Clarifier le commentaire et tester ce maximum, ou appliquer le plafond après l'accentuation si 0,06 doit être une limite absolue. Ce point ne permet pas de conclure à une gêne acoustique sans écoute.

## Réponses aux trois questions

1. **Reconnaissance et niveau à l'oreille : non qualifiés.** Les dix profils sont déterministes, distincts selon la métrique et bornés par les tests. Leur hauteur réelle varie avec la mélodie et les voyelles ; cette métrique n'est pas une épreuve de reconnaissance. Au réglage par défaut 0,05, une syllabe ordinaire demande un gain de 0,035, une exclamation 0,0455, contre 0,009 pour la note d'ambiance et 0,06 pour le tap standard. Ce sont des paramètres de synthèse, pas une mesure de niveau perçu. L'écoute et le dosage final reviennent au propriétaire.
2. **Oui, le bouton général doit couper aussi l'ambiance.** Un interrupteur de son coupé ne doit pas laisser la mélodie de ce même jeu continuer. Le volume d'ambiance de la sauvegarde reste indépendant et n'est pas réécrit. La sonde vérifie le silence pendant une réplique et plus de quatre secondes après, donc au-delà de la période de la mélodie ; elle vérifie aussi le retour des voix et une coupure en cours de phrase. Les sons déjà démarrés gardent leur courte fin d'enveloppe : la garde bloque les nouveaux départs, elle ne coupe pas instantanément les oscillateurs existants. La page masquée est également gardée dans le code ; cette sonde ne constitue pas une mesure spécifique de ce cas.
3. **Oui pour `voice(from, to)`**, avec des indices de graphèmes et l'intervalle `[from, to)`. La même segmentation française sert à la bulle et au babil. Le callback est facultatif, la préférence de volume est relue en cours de phrase, et le remplacement/la fermeture de la conversation annulent l'ancienne boucle. Le passage rapide et le mouvement réduit n'appellent pas la voix pour les caractères affichés d'un coup. Le cache de C4 évite de recommencer le babil à chaque rafraîchissement du store. Courrier et joueur pourront transmettre leur propre fermeture sans introduire un synthétiseur dans l'UI ; leur éventuelle lecture d'un bloc est une décision distincte de ce contrat d'écriture progressive.

## Vérifications indépendantes

- Types racine et packages ; **122 tests CPU** (113 npm test + 1 floor + 1 shapes + 7 basin), build et `verify-dist` (198 assets) verts : `tmp_8e156098`, 55 s, `artifacts/020/relecture-c5/cpu.log`. `verify-voice` garde ses 341 assertions.
- Recette `village-dialogue` d'Opus inchangée, verte : `tmp_6c2afd3d`, 26,006 s, GPU 28 %. Guimauve : une syllabe demandée sur 21 avant passage rapide, trois oscillateurs ; Réglisse : 17 demandes sur 17 à 212 Hz ; village à zéro : aucun babil et zéro oscillateur. Les contrôles C4 de quête, courrier, clavier, manette simulée, doigt et mouvement réduit sont conservés.
- [Sonde reproductible](c5-controle-codex.mjs), verte : `tmp_9a923641`, 26 s Portly, GPU 58 %. Contrôles positifs son activé, silence général, reprise, coupure en cours de phrase, écriture ralentie et comptage des oscillateurs réels. Instrumentation sur le module **effectivement chargé par Vite**, timestamp inclus. Le premier essai de la sonde instrumentait une deuxième instance sans timestamp : son contrôle positif a échoué ; rapport conservé dans `controle/`. C'était une erreur d'instrumentation, pas un défaut du produit ; les assertions sont conservées dans `controle-2/`.
- **Passage complet village : 30/30 vertes au premier essai**, `tmp_c5f425fc`, 1 185 s, après la dernière ligne de coupure générale du son. Zéro erreur JavaScript ou de rendu. GPU du lanceur 45–80 %, des recettes 0 % : relevés séparés, conservés dans les [données consolidées](c5-resultats-codex.json). Aucun rouge à rejouer. Captures natives de la recette à 1440×900, 390×844 et 320×740 regardées : disposition de C4, quatre réponses et contours de focus préservés. La suite `tout` de 40 recettes n'est pas requalifiée par cette relecture ; les deux échecs initiaux rapportés par Opus ne sont pas effacés.

Rejouer la sonde :

```sh
job_id="$(portly temp 'node docs/verification/020/c5-controle-codex.mjs http://127.0.0.1:5274/ artifacts/020/relecture-c5/controle-rejeu' --path "$PWD" --timeout 15m)"
portly wait "$job_id"
```

Les captures et compteurs ne remplacent pas une écoute. Cadence en jeu courbé, périphériques physiques et lecteur d'écran du système non mesurés ici.
