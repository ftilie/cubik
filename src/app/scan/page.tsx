import type { Metadata } from "next";
import { Scanner } from "@/features/scanner/scanner";

export const metadata: Metadata = { title: "Scan", description: "Photograph the six faces of your Rubik's Cube and get a step-by-step solution." };
export default function Page() {
  return <Scanner />;
}
