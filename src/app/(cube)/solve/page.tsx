import type { Metadata } from "next";
import { SolvePanel } from "@/features/playback/solve-panel";

export const metadata: Metadata = { title: "Solve" };
export default function Page() {
  return <SolvePanel />;
}
