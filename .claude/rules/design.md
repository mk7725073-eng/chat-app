# Design

`docs/design/design.md` is the visual reference; read it before UI work.

- The design is the original Puzzle Kingdom app's: night-purple and gold, gradients, emoji icons, Fredoka and Poppins. Do not restyle it unless the user asks.
- Shared colours are tokens in `src/styles/brand.css`; one-off colours from the original stay as literal values in the class names.
- Reused pieces (`.btn-gold`, `.gold-text`, `.glass` and others) are in `src/styles/kingdom.css`; board pieces in `src/styles/games.css`.
- Avoid `tabular-nums`.
