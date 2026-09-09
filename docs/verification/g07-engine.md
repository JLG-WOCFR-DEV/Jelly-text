# G07 — Moteur, qualité, pause

Date : 9 septembre 2026. Branche : `codex/grok-g07-engine`. Runtime visé : façade `src/app/index.ts` uniquement.

Transition GPU réelle (hybride → laboratoire) non validée : le harnais utilise `MockJellyRuntime` avec `availableEngines: ["hybrid", "volumetric"]`.

## Contrôles

| Contrôle | Commande Portly | Code |
| --- | --- | --- |
| Tests moteur (`createMockApp` / laboratoire mock) | `tmp_0da21c6d` · `scripts/verify-ui-engine.ts` | 0 · 33 assertions |
| Suite `npm run check` | `tmp_0fc87108` | 0 · 19 programmes, tsc, Vite |

Serveur : `Jelly Text/dev` · http://127.0.0.1:5273 · healthy.

## Recette navigateur

Harnais `scripts/verify-ui-engine.html` (mock laboratoire, 3 objets, panneau Lumière ouvert).

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Hybride par défaut | Laboratoire off si absent des capacités | Mock hybride seul : bouton Laboratoire disabled |
| 4 objets → labo | `limit-reached`, scène intacte | 4 objets, `engine: hybrid`, code `limit-reached` |
| 3 objets → labo | `setEngine` + `restart: true` | `engine: volumetric`, 3 objets |
| Qualité Auto | Rendu seulement | `quality: auto`, souplesse inchangée (test Node) |
| Profil | Relance explicite | Brouillon puis `labProfile: extended` (test Node) |
| Pause | `setPaused` | `simulation.paused === true` |
| Résolution | Diagnostic fourni, jamais le profil | « indisponible » sans viewport publié |

## Fichiers

- `src/ui/engine-panel.ts`, `src/ui/chrome.ts`, `src/style.css`
- `scripts/verify-ui-engine.ts`, `scripts/verify-ui-engine.html`
- `package.json`
- `docs/verification/g07-engine.md`

## Limites

- Passage réel hybride → laboratoire GPU : non vérifié.
- Pause reste aussi sur la barre (G02).
