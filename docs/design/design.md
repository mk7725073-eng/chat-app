# Puzzle Kingdom design

The look of the original app (`AT_Jwellary_Puzzle`, a Vite project outside this repository), ported here. When in doubt, match the original: its classes are the design, including literal colours, gradients and emoji.

## Colour (`src/styles/brand.css`, `src/styles/kingdom.css`)

| Role | Value | Use |
|---|---|---|
| Night | `#140a3a`, `#22105e`, page radial `#4b23b5` to `#0c0627` | page ground, cards, app bar, tab bar |
| Gold | `#e6c068`, `#b8862b`, bright `#f5c842` | titles, borders, frames, primary buttons |
| Cream | `#fff8ea` | text on night; popup cards |
| Royal | `#6a35e0`, `#4b23b5` | active tab, chat header accents |
| Green pill | `#9dff8a` to `#1f9e42` | the Play pill on game cards |
| Ink / muted | `#111b21` / `#667781` | text on white (private panel) |
| Chat | ground `#efeae2`, own bubble `#d9fdd3`, read tick `#34b7f1` | private panel only |

## Type

Fredoka (`font-game`) for names, titles, numbers and buttons; Poppins for everything else.

## Shapes and pieces

- Cards 20 to 24px radius with a translucent gold border; buttons and pills fully round.
- Named pieces live in `kingdom.css`: `.btn-gold`, `.btn-ghost`, `.pill-green`, `.gold-text`, `.glass`, `.gold-frame`, `.ribbon`, `.result-rib`.
- Bubbles and sparkles float behind every screen; a win rains emoji.
- Emoji are the icons and the game artwork.

## Layout

One column at every width (home grid: 4 cards, 2 under 900px). The bottom tab bar shows on all screens except during a game. A game is a centred column: back pill and title, three stat cards, board in a gold frame, tip, buttons. The private panel floats under the app bar.

## Games

Looks and rules are the original's. Motion runs on `features/games/engine`: fixed-step physics for falling gems and items, drag that follows the finger, and particles. No camera shake, no idle hints, only the original sounds.

## Components

Dialogs and text fields are built on `react-aria-components` and dressed like the original. The BoardUI components installed under `src/components/` are not used by the current screens.

`discord.design.md` is an earlier reference and no longer applies.
