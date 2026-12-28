"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Notice } from "@/components/notice";
import { Workspace } from "@/components/workspace";
import { CubeNet, FACE_NAMES } from "@/features/cube/components/cube-net";
import { CubeView } from "@/features/cube/components/cube-view";
import { FACELETS, FACES, upright, validate, type Face } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { load, solve } from "@/features/playback/session";
import { EditorStage } from "./editor-stage";
import { EMPTY, useEditorStore } from "./editor-store";
import { Palette } from "./palette";

interface Props {
  title: string;
  description: string;
  /** Extra guidance shown above the palette. */
  children?: React.ReactNode;
}

/** Paint a cube on a flat net or directly in 3D, then check and solve it. */
export function StickerEditor({ title, description, children }: Props) {
  const router = useRouter();
  const { stickers, color, setColor, paint, clearFace, load: fill } = useEditorStore();
  const [focus, setFocus] = useState<{ face: Face } | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const issues = useMemo(() => validate(stickers), [stickers]);
  const complete = issues[0]?.code !== "incomplete";
  const flagged = useMemo(() => new Set(complete ? issues.flatMap((i) => i.facelets) : []), [issues, complete]);
  const counts = Object.fromEntries(FACES.map((f) => [f, stickers.split(f).length - 1])) as Record<Face, number>;
  const over = !complete && FACES.some((f) => counts[f] > 9);

  const commit = () => {
    load(stickers);
    void solve();
    router.push("/solve");
  };

  return (
    <Workspace
      stage={
        <EditorStage
          cube={<CubeView view="editor" label="3D preview of the cube you are painting" state={stickers} onSticker={paint} focus={focus} />}
          net={<CubeNet state={stickers} flagged={flagged} maxWidth={400} onSticker={(i) => { paint(i); setFocus({ face: FACELETS[i].face }); }} />}
        />
      }
    >
      <Box>
        <Typography variant="h2" component="h1">{title}</Typography>
        <Typography variant="body2" color="textSecondary">{description}</Typography>
      </Box>
      {children}
      <Palette value={color} onChange={setColor} counts={counts} />
      <Box sx={{ display: { md: "none" } }}>
        <CubeNet state={stickers} flagged={flagged} onSticker={(i) => { paint(i); setFocus({ face: FACELETS[i].face }); }} />
      </Box>

      <Box sx={{ display: "grid", gap: 2.5 }} data-testid="issues">
        {!issues.length && <Notice tone="success">This cube can be solved.</Notice>}
        {!complete && <Notice tone={over ? "error" : "info"}>{over ? "One colour is used more than nine times." : issues[0].message}</Notice>}
        {complete && issues.slice(0, 4).map((issue) => <Notice key={issue.message} tone="error">{issue.message}</Notice>)}
        {complete && issues.length > 4 && <Typography variant="caption" color="textSecondary">And {issues.length - 4} more, probably from the same mistake.</Typography>}
      </Box>

      <Button variant="contained" size="large" disabled={issues.length > 0} onClick={commit}>Solve this cube</Button>

      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
        <Button variant="outlined" onClick={(e) => setMenu(e.currentTarget)} aria-haspopup="menu">Clear a face</Button>
        <Button variant="outlined" onClick={() => fill(EMPTY)}>Clear all</Button>
        <Button variant="outlined" sx={{ gridColumn: "1 / 3" }} onClick={() => fill(upright(useCubeStore.getState().state))}>Copy the Studio cube</Button>
        <Menu open={Boolean(menu)} anchorEl={menu} onClose={() => setMenu(null)}>
          {FACES.map((face) => (
            <MenuItem key={face} onClick={() => { clearFace(face); setFocus({ face }); setMenu(null); }}>{FACE_NAMES[face]}</MenuItem>
          ))}
        </Menu>
      </Box>
    </Workspace>
  );
}
