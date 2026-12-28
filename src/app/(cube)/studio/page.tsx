import type { Metadata } from "next";
import { StudioPanel } from "@/features/playback/studio-panel";

export const metadata: Metadata = { title: "Studio" };
export default function Page() {
  return <StudioPanel />;
}
