import type { ComponentType } from "react";
import MatchBlast from "./match-blast/match-blast";
import MemoryFlip from "./memory-flip/memory-flip";
import type { GameId } from "./meta";
import type { GameProps } from "./shared";
import SlidePuzzle from "./slide-puzzle/slide-puzzle";
import StarCatcher from "./star-catcher/star-catcher";

export const GAME_COMPONENTS: Record<GameId, ComponentType<GameProps>> = {
  puzzle: SlidePuzzle,
  memory: MemoryFlip,
  crush: MatchBlast,
  catch: StarCatcher,
};
