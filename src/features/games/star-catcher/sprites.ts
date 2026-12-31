/* The falling things, as in the original game: emoji, and a tint for their sparks. */
export type SpriteName = "star" | "cherry" | "gift" | "apple" | "coin" | "bomb";

export const EMOJI: Record<SpriteName, string> = {
  star: "⭐",
  cherry: "🍒",
  gift: "🎁",
  apple: "🍎",
  coin: "🪙",
  bomb: "💣",
};

export const TINT: Record<SpriteName, string> = {
  star: "#ffd23f",
  cherry: "#e0294a",
  gift: "#ff7a3d",
  apple: "#e23b3b",
  coin: "#e6c068",
  bomb: "#6d6a7a",
};
