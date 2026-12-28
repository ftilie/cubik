import { kociemba, warmUp } from "./kociemba";
import type { SolverRequest, SolverResponse } from "./types";

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = ({ data }: MessageEvent<SolverRequest>) => {
  let response: SolverResponse;
  try {
    response = { id: data.id, solution: kociemba(data.state) };
  } catch (error) {
    response = { id: data.id, error: error instanceof Error ? error.message : "The solver failed." };
  }
  scope.postMessage(response);
};

warmUp();
