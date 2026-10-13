# G13 — Sauvegarder et importer

Date : 19 septembre 2026. Branche : `codex/grok-g10-a11y`. Runtime visé : façade `src/app/index.ts` uniquement. Recette live IndexedDB après G12. Aucune modification UI : `save-dialog` et `import-dialog` ont suffi.

Enregistrer une copie ne renomme pas la scène vivante. Un JSON invalide ne remplace rien. Quota et stockage indisponible restent couverts par les tests CPU (backends mockés).

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests UI save/import | `tmp_b0686066` · `scripts/verify-ui-save.ts` | 0 · 39 assertions |
| Suite `npm run check` | non relancée | aucun fichier source modifié |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy (réutilisé). Chromium embarqué Cursor, WebGPU réel, IndexedDB réel.

## Recette navigateur

Réglages → Studio → Bibliothèque locale / Fichier. Capture : `.impeccable/review/g13-save-studio.png`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Hint idle | JSON v1 sans toutes les vitesses | « Le JSON v1 ne conserve pas toutes les vitesses physiques instantanées. » |
| Nom accentué | Copie locale, scène inchangée | `Été à Lorient` → « Composition enregistrée dans ce navigateur. » ; Composition reste `JELLY`, 6 objets ; liste « 1 composition » |
| Doublon de nom | IDs distincts | Second enregistrement : « 2 compositions », deux lignes `Été à Lorient` · hybrid |
| Nom vide | Refus, pas d’export JSON | `   ` → « Le nom doit contenir entre 1 et 120 caractères. » ; 2 lignes conservées ; fallback export caché |
| JSON invalide | Scène intacte | `not-json` via `import-file` → « Le fichier ne contient pas un JSON valide. » ; Composition `JELLY`, 6 objets |
| Version inconnue | Refus nommé | `{version:2}` → « Ce fichier n’est pas une scène Jelly Text. » ; 6 objets. CPU : message « version 1 » |
| Coordonnées NaN | Refus, scène intacte | CPU uniquement |
| Quota / stockage indisponible | Message + export JSON | CPU : `QuotaExceededError` « plein » + fallback ; IndexedDB absent « disponible »/« IndexedDB » |
| Verrou save/import | Un seul à la fois | CPU : `SlowBackend` désactive l’import pendant la sauvegarde |
| Rechargement | Scènes persistantes | Reload 5273 → Afficher mes compositions → 2 × `Été à Lorient` |

## Fichiers

- `src/ui/save-dialog.ts` (inchangé)
- `src/ui/import-dialog.ts` (inchangé)
- `src/ui/chrome.ts` (branchement Studio, inchangé)
- `scripts/verify-ui-save.ts` (inchangé)

## Limites

- Quota et IndexedDB manquant : non simulés dans le navigateur live (backends de test).
- NaN : CPU seulement.
- Message live « pas une scène Jelly Text » vs CPU « version 1 » : le décodeur refuse correctement ; pas un défaut du dialogue.
- La liste n’est pas chargée à l’ouverture de Studio : il faut « Afficher mes compositions » (ou un `onSaved`). G14.
- Deux copies `Été à Lorient` restent dans IndexedDB de cet agent ; suppression/récupération : G14.
- Vignettes : non qualifiées ici.
