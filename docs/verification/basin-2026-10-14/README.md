# Bassin d’eau — 14 octobre 2026

Demande : « ajoute un bassin pour pouvoir flotter dans l’eau (avec une eau belle et réaliste) ».

## Utilisation

- **Ajouter → Bassin d’eau** conserve les objets et change le décor. Le même choix est disponible dans **Réglages → Lumière → Sol et décor**.
- **Réglages → Scènes → Au fil de l’eau** présente un lapin, un mochi et un nuage flottants.
- **Déplacer** permet d’entrer dans l’eau, de glisser à sa surface et de sortir en soulevant le personnage au-dessus du bord. La pause fige l’évolution des vagues ; un déplacement manuel peut encore laisser un sillage.
- Le choix du bassin est sérialisé dans la composition et suit annuler/rétablir. Il est réservé au moteur hybride.

## Extension du système existant

Le bassin reprend la céramique ivoire, les formes arrondies et le travertin existant. Ses commandes utilisent les surfaces et contrôles du projet : la scène reste dominante, conformément à [DESIGN.md](../../../DESIGN.md). `DESIGN.md` et `.impeccable/design.json` sont conservés. `PRODUCT.md` est absent ; cette lacune de contexte préexistante n’a pas été réparée dans cette extension.

Le bassin et l’eau sont entièrement construits en code, sans nouvel asset externe. [basin.ts](../../../src/graphics/basin.ts) assemble le bord, la mosaïque aqua immergée et une eau transmissive (IOR 1,333 ; transmission 0,98). Les normales des vagues déforment la réflexion planaire et la lumière projetée sur les carreaux. [water-ripples.ts](../../../src/graphics/water-ripples.ts) conserve au plus douze sillages d’entrée ou de déplacement, pilotés par l’horloge de simulation. [water.ts](../../../src/physics/water.ts) calcule la poussée à partir de volumes SDF mis en cache pour les six formes de mascotte, avec résistance de l’eau et contacts du bassin.

## Vérification disponible

La session rapporte une exécution complète de `npm run check` réussie via Portly (`tmp_96c33109`). Après les corrections de revue, `npm run test:basin && npm run build && node scripts/verify-dist.mjs` a également réussi (`tmp_1b991c50`), avec 599 assertions bassin. Les tests ciblés couvrent notamment la flottaison des six formes, la restauration de la physique, les contacts, la pause, la limite de sillages, la sérialisation, l’historique et la libération des ressources. Ces tests CPU ne qualifient pas à eux seuls la lisibilité du rendu GPU.

Captures natives : [bureau final](desktop-final.jpg), [mobile final](mobile-final.jpg), [déplacement dans l’eau](drag-wakes.jpg), [phase A](wake-phase-a.jpg) et [phase B](wake-phase-b.jpg). Les captures initiales [bureau](desktop-initial.jpg) et [mobile](mobile-initial.jpg) conservent l’état avant les corrections visuelles.

Le [verdict de revue](review-verdict.md) disponible conclut **Partial — visible water response**, avec `disposition: fix`. Les changements de lumière immergée et la distorsion des carreaux sont visibles, mais une crête sortante ou une perturbation de réflexion clairement propagée derrière le nuage reste non prouvée dans ces captures. Le cadrage et la brume mobile sont résolus. Cette dernière passe n’a pas réalisé d’audit plus large ; aucun passage complet du design n’est annoncé.
