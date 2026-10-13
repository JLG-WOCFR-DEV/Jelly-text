# G11 — Éditeur de texte

Date : 16 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement.

Le brouillon Studio quitte `chrome.ts` pour `src/ui/text-editor.ts`. `applyText` reste une commande unique ; IME et collage restent dans le champ jusqu’à confirmation.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests UI texte | `tmp_c113231a` · `scripts/verify-ui-text.ts` | 0 · 33 assertions |
| Tests UI texte (IME apply) | `tmp_330d41a2` | 0 · 31 assertions |
| Suite `npm run check` | `tmp_0f7167c8` | 0 · tsc, Vite, `verify-dist` |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Chromium embarqué Cursor, WebGPU réel. Réglages → Studio. Capture : `.impeccable/review/g11-apply-aaaa.png`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Accueil Studio | Champ = `JELLY`, boules restent | Champ `JELLY`, hint boules, goutte + 5 lettres |
| `aaaa` sans Appliquer | Capitales AAAA, scène inchangée | Preview « Capitales : AAAA… », JELLY encore là, Annuler le brouillon actif dès la saisie |
| Appliquer | Une commande, pause, goutte conservée | Lettres AAAA, goutte, 5 objets, `Annuler : Modifier le texte`, bouton Reprendre |
| Collage `J E L L Y` | Espaces conservés | Preview « Capitales : J E L L Y… » ; apply live refusé par auto-review, couvert CPU |
| Texte vide | Lettres ôtées, goutte conservée | Preview « Capitales : texte vide… », scène encore 5 objets tant qu’on n’applique pas ; apply vide CPU |
| Caractère refusé | Champ invalid, scène intacte | `AAAA€` `aria-invalid`, hint `€`, 5 objets |
| Annuler le brouillon | Retrouve `document.text` | Collage puis € ramenés à `AAAA`, hint idle |
| IME | Composition dans le champ | `compositionstart` désactive Appliquer ; `compositionend` → « Capitales : É… », pas d’`applyText` |

## Fichiers

- `src/ui/text-editor.ts`
- `src/ui/chrome.ts` (branchement Studio)
- `src/style.css`
- `scripts/verify-ui-text.ts`
- `package.json` (`verify-ui-text`)

## Limites

- Aucune liste de polices : le registre de glyphes reste la vérité.
- Le Retour arrière dans le champ est couvert par `verify-input.ts` et le test UI (aucune `deleteSelection`).
- Recette tactile réelle et zoom 200 % : G10, pas rejouées ici.
- Un second `applyText` live (`J E L L Y`, texte vide) n’a pas été recliqué : auto-review a bloqué le clic après le premier apply AAAA. Les deux cas passent dans `verify-ui-text.ts`.
