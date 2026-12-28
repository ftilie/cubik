import type { CubeState } from "@/features/cube/engine";
import type { CubeSolver, Solution, SolverResponse } from "./types";

class WorkerSolver implements CubeSolver {
  private worker: Worker | null = null;
  private nextId = 0;
  private pending = new Map<number, { resolve: (s: Solution) => void; reject: (e: Error) => void }>();

  /** Starts the worker so its tables are ready before the user asks. */
  start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<SolverResponse>) => {
      const request = this.pending.get(data.id);
      this.pending.delete(data.id);
      if ("error" in data) request?.reject(new Error(data.error));
      else request?.resolve(data.solution);
    };
    worker.onerror = () => {
      this.worker = null;
      worker.terminate();
      for (const { reject } of this.pending.values()) reject(new Error("The solver stopped unexpectedly. Please try again."));
      this.pending.clear();
    };
    return (this.worker = worker);
  }

  solve(state: CubeState): Promise<Solution> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.start().postMessage({ id, state });
    });
  }
}

export const solver = new WorkerSolver();
