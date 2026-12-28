// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material/styles";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyMoves, parseMoves, SOLVED } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { EMPTY, useEditorStore } from "@/features/editor/editor-store";
import { StickerEditor } from "@/features/editor/sticker-editor";
import { buildSequence, usePlaybackStore } from "@/features/playback/playback-store";
import { SolvePanel } from "@/features/playback/solve-panel";
import { Timeline } from "@/features/playback/timeline";
import { theme } from "@/theme/theme";

vi.mock("@/features/cube/components/cube-view", () => ({ CubeView: () => null }));
vi.mock("@/features/solver/client", () => ({ solver: { solve: vi.fn(async () => ({ moves: [], elapsed: 0 })) } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

Element.prototype.scrollTo = vi.fn() as never;
const show = (ui: React.ReactNode) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

beforeEach(() => {
  useEditorStore.setState({ stickers: EMPTY, color: "U" });
  usePlaybackStore.setState({ sequence: null, index: 0, playing: false });
});
afterEach(cleanup);

it("paints and erases stickers", async () => {
  show(<StickerEditor title="Editor" description="" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("radio", { name: /^red/ }));
  const [sticker] = screen.getAllByRole("button", { name: "Front face, row 1, column 1: empty" });
  await user.click(sticker);
  expect(useEditorStore.getState().stickers[18]).toBe("R");
  await user.click(sticker);
  expect(useEditorStore.getState().stickers).toBe(EMPTY);
  expect(screen.getByText("48 stickers still need a colour.")).toBeInTheDocument();
});

it("only lets possible cubes be solved", () => {
  useEditorStore.setState({ stickers: applyMoves(SOLVED, ["R"]) });
  const { unmount } = show(<StickerEditor title="Editor" description="" />);
  expect(screen.getByRole("button", { name: "Solve this cube" })).toBeEnabled();
  unmount();
  const broken = SOLVED.split("");
  [broken[5], broken[10]] = [broken[10], broken[5]];
  useEditorStore.setState({ stickers: broken.join("") });
  show(<StickerEditor title="Editor" description="" />);
  expect(screen.getByRole("button", { name: "Solve this cube" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("One edge is flipped");
});

it("steps through a solution with instructions", async () => {
  const start = applyMoves(SOLVED, parseMoves("U R"));
  useCubeStore.setState({ state: start });
  usePlaybackStore.setState({ sequence: buildSequence("solution", start, ["R'", "U'"]) });
  show(<><SolvePanel /><Timeline /></>);
  const user = userEvent.setup();
  expect(screen.getByTestId("instruction")).toHaveTextContent("Move 1 of 2R'Turn the right face counterclockwise.");
  expect(screen.getByRole("button", { name: "Previous move" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Next move" }));
  await user.click(screen.getByRole("button", { name: "Next move" }));
  expect(screen.getByRole("heading", { name: "Solved" })).toBeInTheDocument();
  expect(useCubeStore.getState().state).toBe(SOLVED);
  await user.click(screen.getByRole("button", { name: "Go to move 1, R'" }));
  expect(screen.getByTestId("progress")).toHaveTextContent("1 / 2");
});
