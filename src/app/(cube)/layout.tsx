import { Workspace } from "@/components/workspace";
import { Stage } from "@/features/playback/stage";
import { Timeline } from "@/features/playback/timeline";

/** Studio and Solve share one stage, so the cube stays put when moving between them. */
export default function CubeLayout({ children }: { children: React.ReactNode }) {
  return <Workspace stage={<Stage />} footer={<Timeline />}>{children}</Workspace>;
}
