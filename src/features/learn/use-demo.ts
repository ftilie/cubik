import { useCallback, useEffect, useRef, useState } from "react";
import { applyMove, SOLVED, type CubeState, type Move } from "@/features/cube/engine";
import { visibleTimeout } from "@/lib/visible-timeout";
import { nextTurn, type TurnEvent } from "@/features/cube/store/cube-store";

/** A small self-contained cube for demonstrations. It never touches the Studio cube. */
export function useDemo(initial: CubeState = SOLVED) {
  const [cube, setCube] = useState<{ state: CubeState; turn: TurnEvent | null }>({ state: initial, turn: null });
  const [playing, setPlaying] = useState<string | null>(null);
  const cancel = useRef(() => {});
  useEffect(() => () => cancel.current(), []);

  const step = useCallback((move: Move, ms = 260) => {
    setCube((c) => ({ state: applyMove(c.state, move), turn: nextTurn(move, ms) }));
  }, []);

  const play = useCallback((id: string, from: CubeState, moves: readonly Move[]) => {
    cancel.current();
    setCube({ state: from, turn: null });
    setPlaying(id);
    let i = 0;
    const tick = () => {
      if (i === moves.length) return setPlaying(null);
      step(moves[i++], 480);
      cancel.current = visibleTimeout(tick, 640);
    };
    cancel.current = visibleTimeout(tick, 500);
  }, [step]);

  const stop = useCallback(() => {
    cancel.current();
    setPlaying(null);
  }, []);

  return { ...cube, playing, step, play, stop };
}
