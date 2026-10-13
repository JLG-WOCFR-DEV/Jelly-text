# Vérification — qualité du studio — 27 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d358`. Chrome 153 headless, profil dédié, `http://127.0.0.1:5273/`. Aucun fichier de `src/` n’a été modifié. `npm run check` n’a pas été relancé : la dernière exécution reste Portly `tmp_9af8c662`, exit 0, avant cette passe.

## U6 — chrome

Outil : Chrome piloté par le protocole de débogage, pas MiniDOM, pas VoiceOver, pas un téléphone.

Viewports réellement utilisés : 1280×720, 390×844, 320×568. Le 320×568 est une fenêtre étroite, pas un zoom à 200 %. Un zoom CSS `documentElement.style.zoom = 2` a été appliqué ensuite dans Chrome : la page ne débordait pas (`clientWidth` 1280, `scrollWidth` 1280) et Ajouter restait présent. Ce n’est pas le zoom du système.

Parcours : aide compacte puis complète, Escape ; Ajouter, champ nommé, Escape vers `open-add` ; Tab sur la barre (contour `solid` 2 px) ; à 390 et 320, popover Ajouter et aide complète avec Fermer dans l’écran, Escape, menu des sections qui ne ferme pas la feuille. Galerie : Entrée sur « Tests et laboratoire » ouvre la section, le moteur reste Hybride. Qualité : le select est dans un `label`, Entrée ouvre Réglages avancés sans appliquer de moteur.

DOM : aucun `id` dupliqué, aucune référence `aria-labelledby`, `aria-describedby` ou `aria-controls` cassée, aucun bouton visible sans nom. Les contrôles des panneaux fermés sont dans le DOM mais le Tab de la barre ne s’y arrête pas. Annuler et Rétablir, désactivés au départ, sont absents de cet ordre : comportement natif d’un bouton disabled.

Contraste calculé (texte composé sur le fond réel, formule de luminance relative) :

| Contrôle | Taille | Ratio |
| --- | --- | --- |
| Marque Jelly Text | 19 px | 14,51 |
| Nom JELLY | 11 px | 5,76 |
| Libellé Déplacer | 12 px | 9,03 |
| Ajouter, blanc sur vert | 13 px | 10,35 |
| Exporter | 13 px | 14,51 |
| Texte secondaire | 12 px | 5,76 |
| Fermer de l’aide | 13 px | 9,03 |
| Select Qualité | 14 px | 14,63 |

Le document W3C « Understanding SC 1.4.3 » (WCAG 2.2) publie 4,5:1 pour le texte normal et 3:1 pour le grand texte. Ces mesures sont au-dessus de ces chiffres. Ce n’est pas une certification, et les boutons désactivés n’ont pas été éclaircis.

`prefers-reduced-motion: reduce`, émulé : `transition-property: none`, durée `0s`, animation `none` sur Ajouter. Le personnage n’a pas été rejoué.

Non testé : VoiceOver ou tout autre lecteur d’écran. Gestes tactiles réels. Le focus du champ Ajouter sur petit écran peut ouvrir le clavier : c’est le comportement voulu du popover, et Escape le referme. Ce n’est pas un piège de focus.

Aucun défaut reproductible n’a été corrigé dans le code.

## U7 — fichiers PNG

Répertoire de téléchargement du Chrome de test : `artifacts/ux-qualite-2026-09-27/downloads/`. Pas le dossier personnel.

Carré, contrôles 1080 et 1:1. Fichier `jelly-1080.png`. Signature `89 50 4E 47 0D 0A 1A 0A`. IHDR 1080×1080, 8 bits, couleur 2. 274 487 octets. Échantillonnage : beaucoup de pixels différents, des pixels bleus de la gelée, pas de texte noir en bandeau. L’image ouverte montre la goutte et JELLY, sans la barre Jelly Text. Statut de page : « Téléchargement lancé · jelly-1080.png ». Le nom de composition est resté JELLY.

Après passage au cadre 9:16, l’aperçu reste visible et la légende commence par « Image précédente · 1080 × 1080 px · jelly-1080.png ». Le statut de préparation devient « Préparation · PNG 1215 × 2160 px ».

Portrait, grand côté 2160. Fichier `jelly-2160.png`. Même signature. IHDR 1215×2160. 468 039 octets. Centre échantillonné rgb(132, 165, 185), 1 738 échantillons bleus, 17 350 échantillons différents du centre. L’image ouverte est le plateau en portrait, lettres coupées par le cadre, sans chrome. Une première copie valide a été abîmée ensuite par `sips -g` (fichier réduit à 128 octets). Elle a été réexportée (`tmp_39c9aa98`) et relue sans réencodage.

Annulation et refus d’export : non provoqués dans ce navigateur. Ils restent couverts par `scripts/verify-ui-export.ts` (40 assertions, mock), pas par cette recette.

## Preuves de cette passe

| Job | Quoi | Code |
| --- | --- | --- |
| `tmp_4cae192a` | audit clavier, noms, contraste, 390 et 320 | 0 |
| `tmp_38e1ddf4` | deux téléchargements et contrôles clavier | 0 |
| `tmp_39c9aa98` | réexport du portrait seul | 0 |
| `tmp_6a51f11a` | lecture des pixels du portrait, fichier non modifié | 0 |

Captures de page : `artifacts/ux-qualite-2026-09-27/01-desktop-toolbar.png`, `02-css-zoom-200.png`, `03-390x844.png`, `03-320x568.png`, `04-export-portrait.png`. Fichiers d’export : le dossier `downloads/`.

## Bilan U1–U7

U1 à U5 viennent des passes précédentes (menu Escape, accueil court, galerie, qualité repliable, libellés d’export). Cette passe n’en réécrit pas le code. Elle ajoute l’audit du chrome et les deux PNG sur disque.

## Reste concret

- Téléphone physique, y compris le clavier à l’ouverture d’Ajouter.
- Lecteur d’écran, VoiceOver non utilisé.
- Annulation d’un export déjà lancé, seulement mockée.
