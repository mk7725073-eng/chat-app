export type GameId = "puzzle" | "memory" | "crush" | "catch";

export interface GameMeta {
  id: GameId;
  name: string;
  desc: string;
  icon: string;
  /** Background of the game's picture tile. */
  bg: string;
  /** Corner ribbon: its word and its colours. */
  ribbon?: [string, string];
  lowerBetter: boolean;
  fmtBest: (score: number) => string;
  /** 1 to 3 stars for a win. */
  stars: (score: number, opts: { size: number }) => number;
}

export const GAMES: GameMeta[] = [
  {
    id: "puzzle",
    name: "Slide Master",
    icon: "🧩",
    bg: "linear-gradient(145deg,#ff6fa5,#7b2ff7)",
    desc: "Tiles slide karke castle ki picture poori karo",
    lowerBetter: true,
    fmtBest: (s) => `${s} moves`,
    stars: (m, o) => {
      const [three, two] = o.size === 3 ? [40, 80] : [160, 300];
      return m <= three ? 3 : m <= two ? 2 : 1;
    },
  },
  {
    id: "memory",
    name: "Memory Flip",
    icon: "🃏",
    bg: "linear-gradient(145deg,#38d9f5,#2754e0)",
    desc: "Cards palto aur same pictures ke pairs dhundho",
    lowerBetter: true,
    fmtBest: (s) => `${s} moves`,
    stars: (m) => (m <= 12 ? 3 : m <= 18 ? 2 : 1),
  },
  {
    id: "crush",
    name: "Match Blast",
    icon: "💥",
    bg: "linear-gradient(145deg,#ff9f1a,#ff3d6e)",
    desc: "3 ya zyada same tiles line mein milao",
    ribbon: ["HOT", "from-[#ff3d6e] to-[#ff7a3d] text-white"],
    lowerBetter: false,
    fmtBest: (s) => `${s} pts`,
    stars: (s) => (s >= 2200 ? 3 : s >= 1600 ? 2 : 1),
  },
  {
    id: "catch",
    name: "Star Catcher",
    icon: "⭐",
    bg: "linear-gradient(145deg,#5be37a,#0f8a6a)",
    desc: "Girte stars aur gifts pakdo, bomb se bacho",
    ribbon: ["NEW", "from-[#20c997] to-[#38d9f5] text-white"],
    lowerBetter: false,
    fmtBest: (s) => `${s} pts`,
    stars: (s) => (s >= 600 ? 3 : s >= 420 ? 2 : 1),
  },
];

export const gameById = (id: GameId) =>
  GAMES.find((g) => g.id === id) ?? GAMES[0];

export const dailyGame = (d = new Date()) =>
  GAMES[
    (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % GAMES.length
  ];
