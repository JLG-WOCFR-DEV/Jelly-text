# D3, la règle des gommettes · note d'Opus

25 novembre 2026. Branche `opus/020-d3`, sur `opus/021-recettes-build` (donc `beta/0.1`). **La règle seule** : rien ne s'affiche et rien ne tire encore d'objectifs en jeu. L'écran et le branchement dans `village-session.ts` reviennent à Codex.

## Ce qui est livré

- `packages/sim/stickers.ts` : quinze sortes d'objectifs, cinq tirés par jour (`drawGoals`), leur avancement (`goalProgress`), leur paie (`settleStickers`), cinq jalons à vie, un comptoir de sept meubles (`buyWithStickers`). L'avancement se lit dans ce que la sauvegarde garde déjà du jour. Une seule trace nouvelle : `daily.sold`, posée par `sell`.
- `packages/world/stickers.ts` : ce que l'île offre encore (`stickerFacts`). Les comptes qui dépendent de l'heure prennent le plus pauvre de cette heure et de la suivante.
- Module de sauvegarde `stickers`, version 1, absent avant le premier tirage : une sauvegarde actuelle ne change pas. Une version antérieure du jeu garde le module tel quel (module inconnu).
- Pas d'objectif pendant le premier jour guidé.

## Ce que Codex doit brancher

1. À l'ouverture du village puis à chaque nouveau jour : `drawGoals(s, stickerFacts(s, groundPickups(), heure, eco))`. Passer les trouvailles de la session : les recalculer coûte de 40 à 100 ms.
2. Après chaque changement : `settleStickers(s)` dans le même `store.change`, et annoncer ce qu'il rend.
3. Un écran : les cinq objectifs, les jalons (`milestone`), le solde, le comptoir (`STICKER_SHOP`).

## Vérifié

- `scripts/verify-stickers.ts`, 5 304 assertions. Une année d'un même village, aux douze heures tour à tour, puis un village neuf un jour sur trois, nu puis équipé : **609 journées, toujours cinq objectifs, tous réellement atteints** par les règles du jeu, ensemble, en ne jouant que la seconde des deux heures promises.
- Cinq mutations du code, toutes attrapées : réserve d'usages d'outil, heure suivante, habitants qui rentrent, paie unique, prises déjà faites. Deux d'entre elles passaient la première version du test ; des contrôles indépendants ont été ajoutés.
- `npm run check` : 129/129, types, build, 203 assets.
- Recettes sur le serveur de dev : `village-economy`, `village-import`, `village-tabs`, `game-journey`, `village-museum`, `village-tools`, 6/6 au premier essai.

## Limites

- Un objectif est tenu au moment du tirage. Un joueur qui vend le poisson à donner, ou casse son outil ailleurs, peut le perdre pour la journée.
- L'équilibre n'est pas mesuré avec des joueurs. Dans l'année simulée, qui finit tout chaque jour : 2 600 gommettes, 275 meubles. C'est sans doute généreux.
- Les textes des objectifs ne sont pas écrits.
- Le test prend 20 s seul, 46 s dans la suite. C'est le plus long.
- `--set village` n'a pas été relancé en entier.
- Non relu.
