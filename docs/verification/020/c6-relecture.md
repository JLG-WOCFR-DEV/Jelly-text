# C6 — carte de première prise

Auteur : Codex. Branche `codex/020-c6`, depuis `claude/019-collecte` à l'ouverture de la vague 3 (`5f0cef2`). Serveur Portly du seul worktree Codex, port 5274. Aucun push ni merge. D1 n'est pas commencé.

Une pêche ou une prise au filet réussie ouvre une carte si l'espèce n'était pas encore dans `collection`. Nom, phrase et PNG viennent du même catalogue que la Bonbonthèque. « Nouveau ! » signifie une découverte, pas un don au musée : la pièce reste dans les poches. Une prise ratée ou une espèce déjà connue n'interrompt pas le jeu. Aucun nouveau marqueur ou module de sauvegarde.

Le fossile déterré reste secret. À l'expertise, les espèces nouvellement identifiées ont chacune leur carte, dans l'ordre des poches, sans doublon malgré plusieurs spécimens. Les espèces connues sont sautées ; après la dernière carte on retrouve le conservateur. Les objets ordinaires, plantes et coquillages gardent leur parcours actuel.

La carte utilise le dialogue modal et son isolation de la scène : nom accessible, description liée, focus sur Continuer, Tab/Maj+Tab enfermés et marche suspendue. E, Entrée, Espace et A simulé continuent ; le bouton se touche à 320 px. Échap/B suivent le même chemin que Continuer. Révélation du portrait en 180 ms, supprimée sous Mouvement réduit. Carte opaque centrée, nom de 23 px et vraie image C1 ; aucun raster créé.

## Périmètre

`src/ui/village.ts`, `village.css`, `src/runtime/village-session.ts` réservé dans l'État, et les deux recettes `village-activities`/`village-museum`. Aucun fichier hors zone, aucune modification du moteur, des règles de capture ou de l'enveloppe de sauvegarde.

## Preuves et corrections

Premier contrôle CPU : types racine et packages, **123/123 entrées CPU** (114 par défaut, floor, shapes et sept basin), build et `verify-dist`198 verts ; `artifacts/020/c6/cpu.log`, job `tmp_7c8759e9`. Activités et musée initiaux verts (`targeted.log`, `tmp_c8e238ed`, 55 s).

Les captures ont révélé que la règle générique des h2 ramenait le nom à 17 px ; sélecteur de la carte précisé. Deuxième tour : douze captures natives regardées, poissons, insectes et fossiles dans Studio et prise réelle dans `/apps/game/`, aux largeurs 1440, 390 et 320. Les activités confirment aussi l'absence de carte sur espèce connue et sur poches pleines, l'image chargée, la trace persistée sans don, le focus et Mouvement réduit. Preuves dans `activities-final/`.

Deux rouges supplémentaires ont été conservés :

- `museum-final/` : préparation du groupe sans les objets déjà ramassés ; l'invite réelle était « Ramasser · Plume de réglisse ». Le scénario marque désormais ces trouvailles comme le premier cas ; assertions inchangées.
- `museum-confirmed/` : deux cartes correctes, mais Échap final perdait le retour au conservateur. `PlayInput` appelle `close()` avant les raccourcis UI. Ce point d'entrée passe maintenant par la suite des cartes ; le raccourci ignore Échap déjà consommé, pour ne pas refermer le comptoir rouvert dans le même événement.

Le lancement prématuré du jeu complet `tmp_7ecdf2c1` a été arrêté sans aucune recette terminée (`village/results.json`) pour garder les recettes séquentielles. Les deux autres commandes de confirmation ont arrêté leur chaîne au musée rouge ; aucun passage complet n'y est revendiqué.

**Qualification finale : types ×2, 123/123 CPU, build/dist198 verts après le correctif Échap** (`final.log`, job `tmp_a067e270`). Musée groupé vert, puis **28/30 au passage complet**, sans erreur JS ni de rendu : seules les marches herbier/givre étaient rouges. Leur pêche ouvrait désormais une carte ; le pilote commençait sa route sans l'acquitter, puis son saut de déblocage la fermait en laissant ses directions déjà relâchées. Les deux recettes cliquent maintenant explicitement Continuer avant leur route, sans changer trajet, tolérance ni assertion. Rejouées seules et successivement : **2/2 vertes**, 62,4 et 61,8 s, GPU 13 et 70 % (`replays.log`, `tmp_f3f8e07c`). Le lancement de replay antérieur arrêté avant l'adaptation n'est pas compté.

**Aucun nouveau passage complet après cette adaptation des deux recettes.** Le passage conservé reste à 28/30 dans le rapport ; le code UI y était déjà final. GPU du lanceur 50–85 %, des recettes 0–14 % : relevés distincts. `village-tabs` est verte dans ce passage ; A2 reste ouvert. Les activités du passage complet confirment aussi A simulé pour continuer après l'expertise ; clavier et doigt sont conservés. [Données consolidées](c6-resultats-codex.json).

La finition interne est **ship** pour les douze captures et les parcours prouvés (`artifacts/020/c6/finish-review.md`). Son addendum score le correctif Échap **resolved**, après le rejeu groupé vert. Vérification documentaire achevée (`design-documentation-review.md`), système existant conservé ; relecture croisée d'Opus attendue.

Cadence en jeu, lecteur d'écran du système et manette physique **non mesurés**. L'arbre accessible et la manette injectée ne prétendent pas les remplacer.

## Réponse à Astra le 18 novembre

Relecture `a404f17` sur `astra/020-relecture-c6`, dans `docs/verification/020/c6-relecture-astra.md`.

- **P2, changement d’onglet.** Reproduit sur la branche d’origine. Un `blur` natif atteint le rappel de fermeture alors que le document est encore visible et a perdu le focus. Le premier fossile passe de l’ammonite au trilobite sans action. La carte conserve désormais sa file si la fermeture lui parvient depuis un document caché ou sans focus. Les commandes explicites ont leurs parcours habituels. Le [contrôle Chrome relançable](c6-controle-focus.mjs) observe le `blur` natif, la même carte et le même focus au retour, puis deux Échap volontaires jusqu’à Pistache.
- **P3, portrait.** La recette vérifie les deux dimensions à 128 px après décodage. Elle compare ensuite le PNG servi par le jeu au fichier de l’espèce attendue, octet par octet. Le contrôle accepte les noms d’assets du serveur de développement et du build.

Types racine et packages, puis **114/114 tests CPU** verts (`tmp_f3c11e71`). Contrôle du focus, activités et musée **3/3** (`tmp_f3d235b9`, GPU 5, 70 et 76 %). Dans le contrôle du focus, l’ammonite reste visible après un `blur` natif, la carte retrouve son bouton déjà focalisé et deux Échap volontaires ramènent au conservateur. Les activités vérifient les PNG du poisson, de l’insecte et du fossile, ainsi qu’une prise au doigt dans le jeu. Zéro erreur JS ou de rendu. Captures du retour sur l’ammonite, du fossile à 320 px et du givre regardées.

`--set village` (`tmp_be1acf19`) termine **14 vertes sur 16 recettes renseignées**. Portly arrête le passage au délai configuré de 30 minutes, **14 recettes sans verdict**. `village-frost` passe jusqu’à la coexistence des deux promenades. `village-herbarium` échoue avant la pêche sur une marche et passe seule ensuite (GPU 84 %), jusqu’à la pêche et au retour au salon. `game-camera` échoue dans la suite et seule, avec `island-land` encore masqué au point de plage malgré la pleine visibilité du joueur. Replays séquentiels `tmp_ebd33309`. Les résultats d’Astra sur les promenades et le passage complet historique de C6 restent consignés séparément. Captures et rapports dans `artifacts/020/c6-astra/`.
