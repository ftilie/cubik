"use client";

import Box from "@mui/material/Box";
import { usePathname } from "next/navigation";
import { CubeNet } from "@/features/cube/components/cube-net";
import { CubeDock } from "@/features/cube/components/cube-view";
import { useStageStore } from "@/features/cube/components/stage-store";
import { EditorStage } from "@/features/editor/editor-stage";
import { EMPTY } from "@/features/editor/editor-store";
import { Timeline } from "@/features/playback/timeline";
import { ArticleLayout } from "./article-layout";
import { HomeIntro } from "./home-intro";
import { HomeLayout } from "./home-layout";
import { LoadingScreen } from "./loading-screen";
import { ArticleSkeleton, PanelSkeleton } from "./skeletons";
import { Workspace } from "./workspace";

/**
 * Shown while a page loads. The layout of the next page is already in place, with a skeleton
 * where its content will go. The cube sets off for its new place right away.
 *
 * `panelOnly` is for pages whose layout is shared and therefore already on screen.
 */
export function RouteLoading({ panelOnly = false }: { panelOnly?: boolean }) {
  const path = usePathname();
  const ready = useStageStore((s) => s.ready);
  if (panelOnly) return <PanelSkeleton path={path} />;
  const stage = ready ? <CubeDock /> : <LoadingScreen fill />;
  let content;
  if (path === "/learn") content = <ArticleLayout stage={stage}><ArticleSkeleton /></ArticleLayout>;
  else if (path === "/") content = ready ? <HomeLayout stage={stage}><HomeIntro /></HomeLayout> : <LoadingScreen />;
  else if (path === "/editor") content = <Workspace stage={<EditorStage cube={stage} net={<Box sx={{ visibility: "hidden" }}><CubeNet state={EMPTY} maxWidth={400} /></Box>} />}><PanelSkeleton path={path} /></Workspace>;
  else content = <Workspace stage={stage} footer={path === "/scan" ? undefined : <Timeline />}><PanelSkeleton path={path} /></Workspace>;
  return <Box role="status" aria-label="Loading">{content}</Box>;
}
