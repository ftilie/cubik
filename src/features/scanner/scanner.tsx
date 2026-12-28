"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Camera, Images, ScanLine, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Notice } from "@/components/notice";
import { Workspace } from "@/components/workspace";
import { FACE_NAMES } from "@/features/cube/components/cube-net";
import { CubeView } from "@/features/cube/components/cube-view";
import { COLOR_NAMES, FACES, validate, type Face } from "@/features/cube/engine";
import { EMPTY, useEditorStore } from "@/features/editor/editor-store";
import { StickerEditor } from "@/features/editor/sticker-editor";
import { sticker } from "@/theme/tokens";
import { CaptureDialog, readColors } from "./capture-dialog";
import { GUIDE, refusal } from "./guide";
import { LiveScanner } from "./live-scanner";
import { readPhoto } from "./photo";
import { recognizer } from "./recognize";
import { identifyFaces, reconstruct } from "./reconstruct";
import { isComplete, SCAN_ORDER, toCapture, useScannerStore, type Capture, type Photo } from "./scanner-store";

const read = (photo: Photo) => {
  const { crop, puzzle } = recognizer.locate(photo.pixels);
  return { capture: toCapture(photo, crop, puzzle === "3x3"), refused: refusal(puzzle) };
};

const list = (faces: readonly Face[]) =>
  new Intl.ListFormat("en").format(faces.map((f) => COLOR_NAMES[f]));

export function Scanner() {
  const { captures, active, reviewing, setActive, save, saveAll, setReviewing, restart } = useScannerStore();
  const [editing, setEditing] = useState<{ face: Face; capture: Capture } | null>(null);
  const [live, setLive] = useState(false);
  /** A photo of what looks like another puzzle. The user can still say it is a 3×3. */
  const [refused, setRefused] = useState<{ face: Face; capture: Capture; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const single = useRef<HTMLInputElement>(null);
  const batch = useRef<HTMLInputElement>(null);

  const preview = useMemo(
    () => FACES.map((f, i) => (captures[f] ? readColors(f, captures[f]).join("") : EMPTY.slice(i * 9, i * 9 + 9))).join(""),
    [captures],
  );
  const focus = useMemo(() => ({ face: active }), [active]);
  const done = FACES.filter((f) => captures[f]).length;
  const unsure = SCAN_ORDER.filter((f) => captures[f] && !captures[f].confident);

  const run = async (input: HTMLInputElement, work: (files: File[]) => Promise<void>) => {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    setBusy(true);
    setError(null);
    setRefused(null);
    try {
      await work(files);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That photo couldn't be read.");
    } finally {
      setBusy(false);
    }
  };

  const addOne = async ([file]: File[]) => {
    const { capture, refused: reason } = read(await readPhoto(file));
    if (reason) setRefused({ face: active, capture, reason });
    else setEditing({ face: active, capture });
  };

  const addAll = async (files: File[]) => {
    if (files.length !== 6) throw new Error(`Choose exactly six photos, one of each face. You chose ${files.length}.`);
    const results = (await Promise.all(files.map(readPhoto))).map(read);
    const wrong = files.filter((_, i) => results[i].refused).map((f) => `“${f.name}”`);
    if (wrong.length) {
      throw new Error(`Cubik only solves 3×3 cubes, and ${new Intl.ListFormat("en").format(wrong)} ${wrong.length > 1 ? "look" : "looks"} like another puzzle. If your cube is a 3×3, retake ${wrong.length > 1 ? "those photos" : "that photo"} or add the faces one at a time.`);
    }
    const found = results.map((r) => r.capture);
    const faces = identifyFaces(found.map((c) => c.samples[4]));
    saveAll(Object.fromEntries(faces.map((f, i) => [f, found[i]])) as Record<Face, Capture>);
  };

  const review = () => {
    const { captures: scans } = useScannerStore.getState();
    if (!isComplete(scans)) return;
    const { state, valid, rotated, ambiguous } = reconstruct(scans);
    useEditorStore.getState().load(state);
    if (!valid && validate(state).length >= 6) setOutcome({ tone: "error", text: "These faces don’t fit together as a standard 3×3 cube. Check that every photo shows the same cube and that it has the usual six colours, then scan it again." });
    else if (!valid) setOutcome({ tone: "error", text: "These colours don’t make a possible cube, so at least one was misread. Compare each face with yours and repaint any that differ." });
    else if (ambiguous) setOutcome({ tone: "info", text: "Some photos were taken sideways and more than one cube fits them. Compare every face with yours before solving." });
    else if (rotated.length) setOutcome({ tone: "info", text: `The ${list(rotated)} photo${rotated.length > 1 ? "s were" : " was"} taken at a different angle and has been turned to fit.` });
    else setOutcome(null);
    setReviewing(true);
  };

  if (reviewing) {
    return (
      <StickerEditor title="Check the colours" description="Compare with your cube, holding white on top and green facing you. Pick a colour and tap to correct a sticker.">
        {outcome && <Notice tone={outcome.tone}>{outcome.text}</Notice>}
        <Button variant="outlined" onClick={() => setReviewing(false)}>Back to photos</Button>
      </StickerEditor>
    );
  }

  return (
    <Workspace stage={<CubeView view="scan" label={`How to hold the cube: ${GUIDE[active]}`} state={preview} focus={focus} />}>
      <Box>
        <Typography variant="h2" component="h1">Scan your cube</Typography>
        <Typography variant="body2" color="textSecondary">Show each side of a 3×3 cube to your camera, or upload photos. Nothing leaves your device.</Typography>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 1.5 }} role="group" aria-label="Faces">
        {SCAN_ORDER.map((face) => {
          const capture = captures[face];
          const colors = capture ? readColors(face, capture).join("") : EMPTY.slice(FACES.indexOf(face) * 9, FACES.indexOf(face) * 9 + 9);
          return (
            <ButtonBase
              key={face}
              aria-pressed={face === active}
              aria-label={`${FACE_NAMES[face]} face, ${COLOR_NAMES[face]} centre, ${capture ? "photo added" : "no photo yet"}`}
              onClick={() => (capture && face === active ? setEditing({ face, capture }) : setActive(face))}
              sx={{ flexDirection: "column", gap: 1, p: 1, borderRadius: 1, bgcolor: face === active ? "action.selected" : undefined, "&:hover": { bgcolor: "action.hover" } }}
            >
              <MiniFace colors={colors} />
              <Typography variant="caption" sx={{ textTransform: "capitalize", color: unsure.includes(face) ? "error.main" : face === active ? "text.primary" : "text.secondary" }}>
                {COLOR_NAMES[face]}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>

      {done === 6 ? (
        <Notice tone={unsure.length ? "error" : "success"}>
          {unsure.length ? `The cube was hard to find in the ${list(unsure)} photo${unsure.length > 1 ? "s" : ""}. Adjust the grid there first.` : "All six faces are in."}
        </Notice>
      ) : (
        <Box aria-live="polite">
          <Typography variant="h3" component="h2">{captures[active] ? "Side added" : `Side ${done + 1} of 6`}</Typography>
          <Typography variant="body2" color="textSecondary">{GUIDE[active]}</Typography>
        </Box>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {refused && (
        <Notice tone="error">
          {refused.reason}
          <Box sx={{ mt: 2 }}>
            <Button variant="outlined" size="small" onClick={() => { setEditing({ face: refused.face, capture: refused.capture }); setRefused(null); }}>My cube is a 3×3</Button>
          </Box>
        </Notice>
      )}

      <Box sx={{ display: "grid", gap: 2 }}>
        {done === 6 && (
          <Button variant="contained" size="large" onClick={unsure.length ? () => setEditing({ face: unsure[0], capture: captures[unsure[0]]! }) : review}>
            {unsure.length ? `Adjust the ${COLOR_NAMES[unsure[0]]} face` : "Build my cube"}
          </Button>
        )}
        {done < 6 && (
          <Button variant="contained" size="large" startIcon={<ScanLine size={17} />} onClick={() => { setError(null); setRefused(null); setActive(SCAN_ORDER.find((f) => !captures[f]) ?? active); setLive(true); }}>
            {done ? "Continue with the camera" : "Scan with camera"}
          </Button>
        )}
        {captures[active] && <Button variant="outlined" onClick={() => setEditing({ face: active, capture: captures[active]! })}>Adjust the {COLOR_NAMES[active]} face</Button>}
        <Button
          variant="outlined" loading={busy} loadingPosition="start" startIcon={<Camera size={16} />}
          onClick={() => camera.current?.click()} sx={{ "@media (pointer: fine)": { display: "none" } }}
        >
          {captures[active] ? "Retake photo" : "Take photo"}
        </Button>
        <Button variant="outlined" loading={busy} loadingPosition="start" startIcon={<Upload size={16} />} onClick={() => single.current?.click()}>
          {captures[active] ? `Replace the ${COLOR_NAMES[active]} photo` : `Upload the ${COLOR_NAMES[active]} face`}
        </Button>
        <Button variant="outlined" loading={busy} loadingPosition="start" startIcon={<Images size={16} />} onClick={() => batch.current?.click()}>
          Upload all six at once
        </Button>
        {done > 0 && <Button onClick={() => { restart(); setError(null); setRefused(null); }}>Start over</Button>}
      </Box>

      <Typography variant="caption" color="textSecondary">
        Use even light without glare, and fill most of the photo with the face. When uploading all six, any order works.
      </Typography>

      <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(e) => run(e.currentTarget, addOne)} />
      <input ref={single} hidden type="file" accept="image/*" data-testid="upload-one" onChange={(e) => run(e.currentTarget, addOne)} />
      <input ref={batch} hidden type="file" accept="image/*" multiple data-testid="upload-all" onChange={(e) => run(e.currentTarget, addAll)} />

      {live && <LiveScanner onClose={() => setLive(false)} onDone={() => { setLive(false); review(); }} />}
      {editing && (
        <CaptureDialog
          face={editing.face}
          initial={editing.capture}
          onClose={() => setEditing(null)}
          onSave={(capture) => { save(editing.face, capture); setEditing(null); }}
        />
      )}
    </Workspace>
  );
}

const MiniFace = ({ colors }: { colors: string }) => (
  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "2px", width: "100%", maxWidth: 44 }}>
    {Array.from(colors, (c, i) => (
      <Box key={i} sx={{ aspectRatio: "1", borderRadius: "2px", bgcolor: c === "-" ? "divider" : sticker[c as Face], boxShadow: c === "-" ? "none" : "inset 0 0 0 1px rgba(0,0,0,0.15)" }} />
    ))}
  </Box>
);
