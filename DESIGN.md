---
name: Jelly Text
description: Transmissive jelly letters with quiet ivory editor chrome.
colors:
  paper: "#e8d9c4"
  ink: "#2a2218"
  muted: "#675746"
  surface: "#faf7f0"
  primary: "#33452c"
  primary-hover: "#455d38"
  selected: "#e6eccc"
typography:
  label:
    fontFamily: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    fontSize: "13px"
    lineHeight: 1.35
  panel-title:
    fontSize: "17px"
    fontWeight: 650
    letterSpacing: "-.02em"
rounded:
  control: "7px"
  icon: "8px"
  action: "9px"
  surface: "14px"
spacing:
  group: "12px"
  popover: "20px"
components:
  button-add:
    backgroundColor: "{colors.primary}"
    textColor: "#fff"
    rounded: "{rounded.action}"
    padding: "0 17px"
  button-add-hover:
    backgroundColor: "{colors.primary-hover}"
  button-tool-selected:
    backgroundColor: "{colors.selected}"
    textColor: "#334218"
    rounded: "{rounded.icon}"
  creation-panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.surface}"
    padding: "{spacing.popover}"
    width: "320px"
---

# Design System: Jelly Text

## Overview

Jelly Text is a playground of transmissive jelly letters. The material is the product; chrome stays out of the way. Warm ivory surfaces and green controls frame the scene, with a centered toolbar and creation controls revealed on demand.

This records the implemented editor chrome and mascot, without extending the product brief. Sources: `src/style.css`, `src/ui/{toolbar,chrome,shell,help}.ts`, and `src/graphics/mascot.ts`. Visual evidence is in `.impeccable/review/`.

**Key Characteristics:**
- Quiet floating controls.
- Warm ivory and green.
- Soft, expressive jelly objects.

## Colors

Primary green marks Ajouter; pale green marks selected tools and the text insertion action. Ivory carries the toolbar, creation panel, and help. Warm paper, dark ink, and muted brown retain the surrounding editor palette. Scene materials remain editable; the chrome palette does not constrain every object.

## Typography

System sans-serif keeps labels compact. Toolbar labels use the label role; the creation heading uses the panel-title role. Help uses a smaller heading (15px) and body (12px, line-height 1.4). Text entry stays at 16px.

## Layout

The toolbar sits at the horizontal center, at least 12px below the top safe area. Groups separate history, move/deform, framing/playback, and help/settings; Ajouter follows them.

At widths up to 600px, the toolbar wraps and centers its groups; icon controls become 36px wide and 44px tall, and Ajouter stays at least 44px tall. The scene reserves the measured toolbar height. Creation opens below the rail, aligned to its right edge, limited by viewport width and keyboard space. Help is centered below the rail.

Settings use a side panel above 800px and a bottom sheet at or below 800px. The viewport reserves visible panel space; mobile keyboard insets also adjust the sheet.

## Elevation & Depth

The toolbar uses a low two-layer shadow; the creation panel has a deeper two-layer shadow. Help retains its subtle outline and ambient shadow. Exact shadows live in the sidecar. Gloss and transmission belong to scene objects.

## Shapes

Compact rounded rectangles distinguish controls from larger rounded surfaces. The mascot has one rounded body, two dark eyes, a curved smile and discreet pink cheeks (#f59fae at 48% opacity). Joy opens a wider smile with a small pink tongue (#f3a6b9). These accents belong to the face; chrome retains the quiet green and ivory palette. Facial geometry follows the body's deformation and is hidden by depth when viewed from behind.

## Components

The default companion is **Petit fantôme**: the fresh welcome scene, initial character choices and the Mascotte/Duo presentation scenes use this silhouette. Other shapes remain explicit choices; saved characters keep their authored shape.

- **Toolbar:** icon controls carry accessible French names. Move and deform expose their selected state; unavailable actions dim and disable. Keyboard focus has a visible two-pixel outline with an offset.
- **Ajouter:** opens a labeled text field plus Goutte and Mascotte choices. Opening focuses the field; successful insertion closes the panel and returns focus to Ajouter. Escape closes it; an outside pointer closes it. Empty text cannot be submitted.
- **Help:** provides short gesture instructions and a Compris action. Dismissal is remembered. Opening help closes Ajouter, and opening Ajouter closes help.
- **Mascotte:** a dedicated settings panel targets one mascot, offers Rebondir, Malaxer and Explorer, and names the body's current reaction and material. Its 72 px portrait is drawn for small sizes: rounded silhouette, small eyes, restrained mouth and soft cheeks. The six shapes and the target's color share one illustration family across Ajouter, Mascotte and Scènes. The expression names still follow the 3D reactions; menu drawings have their own proportions. Insertion selects the new mascot and opens this panel. Play controls use the existing simulation and history; exploration follows the selected identity. Duo pairs a blue jelly with a smaller strawberry candy using distinct physical recipes and no fusion.
- **Explorer controls:** a compact ivory pad appears only during exploration, clear of the character framing. Four 48 px directional buttons support held pointers, multiple touches, and keyboard activation; Sauter triggers one jump per press. Terminer returns to editing. Pause, cancellation, focus loss, hidden tabs and disposal release held controls. Keyboard movement stays independent of pointer releases.
- **Motion:** chrome changes state immediately. The mascot blinks on a 4.7-second cycle: 75 ms close, 40 ms shut, 155 ms reopen, with per-object phase. Grabbing narrows its eyes and opens its mouth; descending looks down with a surprised mouth before impact; landing or releasing leads to a joyful open grin. Nine expressions share the simulation clock, interpolate from their current pose, and freeze in pause. Reduced motion suppresses idle blinking and CSS transitions/animations; facial feedback during grabbing remains. Faces are rendered for the hybrid engine.

## Do's and Don'ts

- Do keep the scene visually dominant.
- Do keep move and deform as distinct, visibly selected tools.
- Do retain a single rounded mascot body with a small expressive face.
- Don't give the mascot a bilobed body.
- Don't leave Ajouter and Aide open together.
