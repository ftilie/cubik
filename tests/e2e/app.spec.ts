import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { applyMoves, isSolved, parseMoves, SOLVED } from "../../src/features/cube/engine";
import { photo, pyramid } from "../unit/synthetic";

const state = async (page: Page) => (await page.getByTestId("cube").getAttribute("data-state"))!;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

test("scramble, solve, and step through the solution", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Scramble one" }).click();
  await expect(page).toHaveURL("/studio");
  await expect(page.getByRole("region", { name: "Scramble" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Replay" })).toBeVisible({ timeout: 20_000 });
  const scrambled = await state(page);
  expect(isSolved(scrambled)).toBe(false);

  await page.getByRole("button", { name: "Solve", exact: true }).click();
  await expect(page.getByTestId("instruction")).toContainText("Move 1 of");
  await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByTestId("instruction")).toContainText("Move 2 of");
  await page.getByRole("button", { name: "Previous move" }).click();
  expect(await state(page)).toBe(scrambled);

  await page.getByRole("button", { name: "2 times speed" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Solved" })).toBeVisible({ timeout: 30_000 });
  expect(await state(page)).toBe(SOLVED);
});

test("playback controls stay centred, and the current move stays in view", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Scramble", exact: true }).click();
  const bar = page.getByRole("region", { name: "Scramble" });
  const play = bar.getByRole("button", { name: "Replay" });
  await expect(play).toBeVisible({ timeout: 40_000 });
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(bar.locator("[aria-current=step]")).toBeInViewport({ ratio: 1 });
    const [outer, inner] = [(await bar.boundingBox())!, (await play.boundingBox())!];
    expect(Math.abs(outer.x + outer.width / 2 - inner.x - inner.width / 2)).toBeLessThan(1);
    // Going back to the start by mistake loses your place, so it must not be under Play.
    const restart = (await bar.getByRole("button", { name: "Back to start" }).boundingBox())!;
    expect(restart.x > inner.x + inner.width + 16 || restart.x + restart.width < inner.x - 16).toBe(true);
  }
});

test("pages open at the top, with the whole cube in view", async ({ page }) => {
  await page.goto("/learn");
  await page.locator("canvas").waitFor();
  for (const name of ["Solve", "Studio", "Editor", "Scan"]) {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Learn the cube");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(`/${name.toLowerCase()}`);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 0.99 });
    await page.getByRole("link", { name: "Learn", exact: true }).click();
    await expect(page).toHaveURL("/learn");
  }
});

test("the cube goes straight to its place on the home page while that loads", async ({ page }) => {
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.continue().catch(() => {});
  });
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const seen: { path: string; y: number }[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const box = document.querySelector("canvas")!.getBoundingClientRect();
      seen.push({ path: location.pathname, y: box.y + box.height / 2 });
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByRole("link", { name: "Cubik home" }).click();
  await expect(page).toHaveURL("/");
  await page.waitForTimeout(1800);
  const seen = await page.evaluate(() => (window as unknown as { seen: { path: string; y: number }[] }).seen);
  // The first frame on the new page is read before the flight starts.
  const heights = seen.slice(seen.findIndex((s) => s.path === "/") + 2).map((s) => s.y);
  const [from, to] = [seen[0].y, heights.at(-1)!];
  expect(Math.max(...heights)).toBeLessThan(Math.max(from, to) + 2);
  expect(Math.min(...heights)).toBeGreaterThan(Math.min(from, to) - 2);
});

test("the cube glides all the way into place on every page", { tag: "@safari" }, async ({ page }) => {
  await page.goto("/");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const seen: number[][] = [];
    Object.assign(window, { seen });
    const tick = document.createElement("div");
    tick.style.cssText = "position:fixed;height:1px;width:1px;visibility:hidden";
    document.body.append(tick);
    // This runs after everything else in a frame, right before it is painted.
    new ResizeObserver(() => {
      const { x, y, width, height } = document.querySelector("canvas")!.getBoundingClientRect();
      seen.push([x + width / 2, y + height / 2, Math.min(width, height)]);
    }).observe(tick);
    let wide = false;
    const look = () => { tick.style.width = (wide = !wide) ? "2px" : "1px"; requestAnimationFrame(look); };
    look();
  });
  const apart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const name of ["Editor", "Studio", "Learn", "Editor", "Solve", "Learn", "Scan", "Editor", "Cubik home", "Solve", "Editor"]) {
    await page.evaluate(() => { (window as unknown as { seen: number[][] }).seen.length = 0; });
    await page.getByRole("link", { name, exact: true }).filter({ visible: true }).click();
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(() => (window as unknown as { seen: number[][] }).seen);
    const whole = apart(seen[0], seen.at(-1)!);
    const steps = seen.slice(1).map((s, i) => apart(s, seen[i])).filter((d) => d > 0.01);
    // It slows down to a stop. Skipping the last part of the way would make the last step a big one.
    expect(steps.at(-1) ?? 0, `the last step on the way to ${name}`).toBeLessThan(1 + whole * 0.03);
  }
});

test("the cube never falls back to the size it had on the last page", async ({ page }) => {
  await page.goto("/learn");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const wrong: string[] = [];
    Object.assign(window, { wrong });
    const look = () => {
      const canvas = document.querySelector("canvas")!;
      const area = canvas.parentElement!.parentElement!;
      if (Math.abs(canvas.clientHeight - area.clientHeight) > 1 || Math.abs(canvas.clientWidth - area.clientWidth) > 1) {
        wrong.push(`${location.pathname}: ${canvas.clientWidth}x${canvas.clientHeight} in ${area.clientWidth}x${area.clientHeight}`);
      }
      requestAnimationFrame(look);
    };
    look();
    // Scrolling makes the canvas measure itself again, a moment later. Keep that going throughout.
    setInterval(() => window.dispatchEvent(new Event("scroll")), 56);
  });
  for (const name of ["Solve", "Studio", "Cubik home", "Editor", "Scan"]) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole("link", { name, exact: true }).click();
    await page.waitForTimeout(900);
    await page.getByRole("link", { name: "Learn", exact: true }).click();
    await page.waitForTimeout(900);
  }
  expect(await page.evaluate(() => (window as unknown as { wrong: string[] }).wrong)).toEqual([]);
});

test("the header and stage buttons line up on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/studio");
  const center = async (name: string) => {
    const box = (await page.getByRole("button", { name }).filter({ visible: true }).boundingBox())!;
    return box.x + box.width / 2;
  };
  expect(await center("Reset the view")).toBeCloseTo(await center("Switch between light and dark"), 0);
});

test("tumble the cube past its poles, then turn a layer that is upside down", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(500);
  const box = (await page.locator("canvas").boundingBox())!;
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  // Half a turn upwards, in two strokes beside the cube.
  const half = box.height / 2 / 0.8;
  for (let i = 0; i < 2; i++) await drag(box.x + 8, box.y + box.height * 0.8, 0, -half / 2);
  await page.waitForTimeout(1500);

  // The bottom is now on top, with the left face at the front left. Drag its middle layer to the right.
  const unit = Math.min(box.width, box.height) / 12;
  await drag(box.x + box.width / 2 - unit * 1.2, box.y + box.height / 2 + unit * 2, unit * 1.5, unit * 0.4);
  // The turn counts once its layer has snapped into place.
  await expect.poll(() => state(page)).toBe(applyMoves(SOLVED, ["E'"]));

  // A key pressed before that still comes second.
  await drag(box.x + box.width / 2 - unit * 1.2, box.y + box.height / 2 + unit * 2, unit * 1.5, unit * 0.4);
  await page.keyboard.press("r");
  await expect.poll(() => state(page)).toBe(applyMoves(SOLVED, ["E'", "E'", "R"]));
});

test("a layer snaps into place when the drag stops, before the button is released", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1000);
  const box = (await page.locator("canvas").boundingBox())!;
  const unit = Math.min(box.width, box.height) / 12;
  const [x, y] = [box.x + box.width / 2 - unit, box.y + box.height / 2 + unit];
  const look = async () => sharp(await page.locator("canvas").screenshot()).removeAlpha().raw().toBuffer();
  const changed = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Number(Math.abs(v - b[i]) > 40), 0) / a.length;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + unit * 1.4, y + unit * 0.4, { steps: 8 });
  await page.waitForTimeout(600);
  const waiting = await look();
  expect(await state(page)).toBe(SOLVED);

  // Moving on picks the layer up again, and stopping snaps it once more.
  await page.mouse.move(x + unit * 0.7, y + unit * 0.2, { steps: 4 });
  await page.mouse.move(x + unit * 1.4, y + unit * 0.4, { steps: 4 });
  await page.waitForTimeout(600);
  expect(changed(waiting, await look())).toBeLessThan(0.002);

  await page.mouse.up();
  await expect.poll(() => state(page)).not.toBe(SOLVED);
  await page.waitForTimeout(500);
  expect(changed(waiting, await look())).toBeLessThan(0.002);
});

test("the timeline slides away, and the cube grows with it", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.keyboard.press("r");
  await page.goto("/solve");
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Find a solution" }).click();
  await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByRole("heading", { name: "Solved", exact: true })).toBeVisible();
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const bars = new Set<number>(), wrong: string[] = [];
    Object.assign(window, { bars, wrong });
    const channel = new MessageChannel();
    // Runs just after each frame is painted.
    channel.port1.onmessage = () => {
      const canvas = document.querySelector("canvas")!, area = canvas.parentElement!.parentElement!;
      bars.add(Math.round(document.querySelector(".MuiCollapse-root")?.clientHeight ?? 0));
      if (Math.abs(canvas.clientHeight - area.clientHeight) > 1) wrong.push(`${canvas.clientHeight} in ${area.clientHeight}`);
    };
    const look = () => { channel.port2.postMessage(0); requestAnimationFrame(look); };
    look();
  });
  await page.keyboard.press("u");
  await expect(page.locator(".MuiCollapse-root")).toHaveCount(0);
  const { bars, wrong } = await page.evaluate(() => {
    const seen = window as unknown as { bars: Set<number>; wrong: string[] };
    return { bars: seen.bars.size, wrong: seen.wrong };
  });
  expect(bars).toBeGreaterThan(4);
  expect(wrong).toEqual([]);
});

test("solve by turning the cube by hand", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  for (const key of ["r", "u", "f"]) await page.keyboard.press(key);
  await page.goto("/solve");
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Find a solution" }).click();
  const instruction = page.getByTestId("instruction");
  await expect(instruction).toContainText("Move 1 of 3", { timeout: 30_000 });

  await page.keyboard.press("Shift+F");
  await expect(instruction).toContainText("Move 2 of 3");
  await page.keyboard.press("r");
  await expect(instruction).toContainText("That wasn’t the next move.");
  await page.keyboard.press("Shift+R");
  await expect(instruction).toContainText("Move 2 of 3");
  await page.keyboard.press("Shift+U");
  await page.keyboard.press("Shift+R");
  await expect(page.getByRole("heading", { name: "Solved", exact: true })).toBeVisible();
  expect(await state(page)).toBe(SOLVED);
});

test("the arrow moves on only after the cube has turned", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  for (const key of ["Shift+U", "r", "r"]) await page.keyboard.press(key);
  await page.goto("/solve");
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Find a solution" }).click();
  await expect(page.getByTestId("instruction")).toContainText("Move 1 of 2", { timeout: 30_000 });
  // This label belongs to the arrow, which is itself drawn in the canvas.
  await expect(page.getByText("Half turn (180°)")).toBeVisible();
  const waited = await page.evaluate(() => new Promise<number>((resolve) => {
    const start = performance.now();
    (document.querySelector('button[aria-label="Next move"]') as HTMLElement).click();
    const look = () => (document.body.innerText.includes("Half turn (180°)") ? requestAnimationFrame(look) : resolve(performance.now() - start));
    requestAnimationFrame(look);
  }));
  // A half turn takes 784 ms.
  expect(waited).toBeGreaterThan(700);
  await expect(page.getByTestId("instruction")).toContainText("Move 2 of 2");
});

test("turn layers by button, keyboard and drag; undo; survive a reload", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Turn the right face clockwise." }).click();
  await page.keyboard.press("Shift+U");
  expect(await state(page)).toBe(applyMoves(SOLVED, parseMoves("R U'")));
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("status")).toHaveText("Solved");

  // Just below centre is the front/right edge; to its left is the front face.
  await page.waitForTimeout(500);
  const box = (await page.locator("canvas").boundingBox())!;
  const unit = Math.min(box.width, box.height) / 12;
  const [x, y] = [box.x + box.width / 2 - unit, box.y + box.height / 2 + unit];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + unit * 1.5, y + unit * 0.4, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("status")).toHaveText("Unsolved");
  const turned = await state(page);
  expect([applyMoves(SOLVED, ["E"]), applyMoves(SOLVED, ["D"])]).toContain(turned);

  // A layer follows the finger, but letting go early puts it back.
  await page.waitForTimeout(500);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + unit * 0.35, y, { steps: 4 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await state(page)).toBe(turned);

  // Dragging empty space only moves the camera.
  await page.mouse.move(box.x + 12, box.y + box.height - 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + box.height - 40, { steps: 5 });
  await page.mouse.up();
  expect(await state(page)).toBe(turned);

  await page.reload();
  await expect(page.getByTestId("cube")).toHaveAttribute("data-state", turned);
});

test("dragging the homepage cube spins it without turning a layer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("canvas").waitFor();
  await expect(page.getByRole("status", { name: /^Loading/ })).toHaveCount(0);
  await page.waitForTimeout(800);
  const box = (await page.locator("canvas").boundingBox())!;
  const spot = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const clip = { x: spot.x - 80, y: spot.y - 80, width: 160, height: 160 };
  // The demo may turn a layer between shots, so compare shots of the same cube.
  const before = await state(page);
  const first = await page.screenshot({ clip });
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x + 90, spot.y + 10, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => state(page), { timeout: 30_000, intervals: [100] }).toBe(before);
  expect((await page.screenshot({ clip })).equals(first)).toBe(false);
});

test("the cube keeps its angle when you leave and come back", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1500);
  const box = (await page.locator("canvas").boundingBox())!;
  const clip = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.2, width: box.width * 0.6, height: box.height * 0.6 };
  const pixels = async () => sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer();
  const difference = (a: Buffer, b: Buffer) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

  const opening = await pixels();
  await page.mouse.move(box.x + 12, box.y + box.height - 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 110, box.y + box.height - 50, { steps: 6 });
  await page.mouse.up();
  // Let the cube glide to a stop.
  let left = await pixels();
  await expect.poll(async () => {
    const previous = left;
    await page.waitForTimeout(300);
    left = await pixels();
    return difference(previous, left);
  }).toBeLessThan(0.01);
  expect(difference(opening, left)).toBeGreaterThan(8);

  await page.getByRole("link", { name: "Learn", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Learn the cube" })).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole("link", { name: "Studio", exact: true }).click();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1000);
  expect(difference(left, await pixels())).toBeLessThan(1);
});

test("one cube travels between pages and shows the right state on each", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1000);
  await page.keyboard.press("r");
  await page.locator("canvas").evaluate((canvas) => { canvas.dataset.original = "yes"; });
  const inPlace = async () => {
    const [cube, canvas] = [await page.getByTestId("cube").boundingBox(), await page.locator("canvas").boundingBox()];
    return Math.abs(cube!.x - canvas!.x) + Math.abs(cube!.y - canvas!.y) + Math.abs(cube!.width - canvas!.width) + Math.abs(cube!.height - canvas!.height);
  };
  for (const name of ["Learn", "Scan", "Editor", "Solve", "Learn", "Studio"]) {
    // Leave before the last move has landed, as a quick user would.
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(`/${name.toLowerCase()}`);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.locator("canvas")).toHaveAttribute("data-original", "yes");
  }
  await expect.poll(inPlace).toBeLessThan(2);
  expect(await state(page)).toBe(applyMoves(SOLVED, ["R"]));

  // The cube still responds after its travels.
  await page.waitForTimeout(500);
  await page.keyboard.press("Shift+R");
  expect(await state(page)).toBe(SOLVED);
});

test("the cube stays on screen while a slow page loads", async ({ page }) => {
  await page.goto("/studio");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1200);
  // Hold back page data, and count any frame in which the cube is missing.
  await page.route(/_rsc=|\/_next\/static\/chunks/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.evaluate(() => {
    const watch = window as unknown as { missing: number; flying: number; early: number };
    watch.missing = watch.flying = watch.early = 0;
    const tick = () => {
      const box = document.querySelector("canvas")?.getBoundingClientRect();
      if (!box?.width) watch.missing++;
      if (document.documentElement.dataset.cube === "flying") {
        watch.flying++;
        const shown = [...document.querySelectorAll("section[aria-label=Controls] > *")].some((e) => Number(getComputedStyle(e).opacity) > 0);
        if (shown) watch.early++;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  for (const name of ["Learn", "Scan"]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByTestId("cube")).toBeVisible();
    await expect(page).toHaveURL(`/${name.toLowerCase()}`);
    await page.waitForTimeout(900);
  }
  const seen = await page.evaluate(() => {
    const { missing, flying, early } = window as unknown as { missing: number; flying: number; early: number };
    return { missing, early, flew: flying > 5, landed: !document.documentElement.dataset.cube };
  });
  // Skeletons and content wait until the cube has landed.
  expect(seen).toEqual({ missing: 0, early: 0, flew: true, landed: true });
});

test("moves wait while the tab is hidden, instead of piling up", async ({ page }) => {
  await page.goto("/");
  await page.locator("canvas").waitFor();
  const start = await state(page);
  await expect.poll(() => state(page)).not.toBe(start);
  const hide = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  const held = await state(page);
  await page.waitForTimeout(2500);
  expect(await state(page)).toBe(held);
  await hide(false);
  await expect.poll(() => state(page)).not.toBe(held);
});

test("paint a cube and solve it", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Turn the front face clockwise." }).click();
  await page.goto("/editor");
  await expect(page.getByText("48 stickers still need a colour.")).toBeVisible();
  await page.getByRole("button", { name: "Copy the Studio cube" }).click();
  await expect(page.getByText("This cube can be solved.")).toBeVisible();

  await page.getByRole("radio", { name: /^blue/ }).click();
  const sticker = page.getByRole("button", { name: "Top face, row 1, column 1: white" });
  await sticker.click();
  await expect(page.getByRole("alert").first()).toContainText("8 white stickers");
  await page.getByRole("radio", { name: /^white/ }).click();
  await page.getByRole("button", { name: "Top face, row 1, column 1: blue" }).click();
  await page.getByRole("button", { name: "Solve this cube" }).click();
  await expect(page.getByTestId("instruction")).toContainText("Move 1 of 1F'", { timeout: 30_000 });
});

const target = applyMoves(SOLVED, parseMoves("R U2 F' L D B2 U' R2 F D'"));
const upload = async (index: number, turned = false) => {
  let face = target.slice(index * 9, index * 9 + 9);
  if (turned) face = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => face[i]).join("");
  const { data, width, height } = photo(face, { light: [1.05, 0.96, 0.82], x: 90 + index * 15 });
  const buffer = await sharp(Buffer.from(data.buffer), { raw: { width, height, channels: 4 } }).removeAlpha().jpeg({ quality: 80 }).toBuffer();
  return { name: `face-${index}.jpg`, mimeType: "image/jpeg", buffer };
};

test("scan six photos in any order, one of them sideways", async ({ page }) => {
  await page.goto("/scan");
  await page.getByTestId("upload-all").setInputFiles(await Promise.all([upload(5), upload(0), upload(3, true), upload(1), upload(4), upload(2)]));
  await page.getByRole("button", { name: "Build my cube" }).click();
  await expect(page.getByText("This cube can be solved.")).toBeVisible();
  await expect(page.getByText(/yellow photo was taken at a different angle/)).toBeVisible();
  expect(await state(page)).toBe(target);
  await page.getByRole("button", { name: "Solve this cube" }).click();
  await expect(page.getByTestId("instruction")).toContainText("Move 1 of", { timeout: 30_000 });
});

test("scan one face at a time, and explain bad uploads", async ({ page }) => {
  await page.goto("/scan");
  for (const index of [2, 1, 5, 4, 0, 3]) {
    await page.getByTestId("upload-one").setInputFiles(await upload(index));
    await page.getByRole("button", { name: "Use this face" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await page.getByRole("button", { name: "Build my cube" }).click();
  await expect(page.getByText("This cube can be solved.")).toBeVisible();
  expect(await state(page)).toBe(target);

  await page.getByRole("button", { name: "Back to photos" }).click();
  await page.getByTestId("upload-one").setInputFiles({ name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("nope") });
  await expect(page.getByText(/couldn't be opened/)).toBeVisible();
});

const jpeg = async (name: string, { data, width, height }: ReturnType<typeof photo>) =>
  ({ name, mimeType: "image/jpeg", buffer: await sharp(Buffer.from(data.buffer), { raw: { width, height, channels: 4 } }).removeAlpha().jpeg({ quality: 85 }).toBuffer() });
const FOUR = "URFDLBUFRBDLFURB";

test("other puzzles are turned away", async ({ page }) => {
  await page.goto("/scan");
  await page.getByTestId("upload-one").setInputFiles(await jpeg("big.jpg", photo(FOUR, { n: 4 })));
  await expect(page.getByText("This looks like a 4×4 or larger cube. Cubik only solves 3×3 cubes.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByTestId("upload-one").setInputFiles(await jpeg("pyramid.jpg", pyramid("URFDLBURF")));
  await expect(page.getByText(/If your puzzle doesn’t have three rows of three/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Use this face" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByTestId("upload-all").setInputFiles([...await Promise.all([0, 1, 2, 3, 4].map((i) => upload(i))), await jpeg("big.jpg", photo(FOUR, { n: 4 }))]);
  await expect(page.getByText(/“big.jpg” looks like another puzzle/)).toBeVisible();
});

/** Replaces the camera with a canvas. `show` puts a picture in front of it. */
async function fakeCamera(page: Page) {
  // Phones film upright, computers sideways.
  const width = page.viewportSize()!.width > 900 ? 900 : 480;
  await page.addInitScript((width) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, 640];
    const context = canvas.getContext("2d")!;
    let picture: HTMLImageElement | null = null;
    const watch = window as unknown as { show: (url: string) => Promise<void>; tracks: MediaStreamTrack[] };
    watch.tracks = [];
    watch.show = async (url) => { const image = new Image(); image.src = url; await image.decode(); picture = image; };
    setInterval(() => { if (picture) context.drawImage(picture, (width - 480) / 2, 0); else context.fillRect(0, 0, width, 640); }, 40);
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(25);
      watch.tracks.push(...stream.getTracks());
      return stream;
    };
  }, width);
  return async (picture: ReturnType<typeof photo>) => {
    const { buffer } = await jpeg("frame.jpg", picture);
    await page.evaluate((url) => (window as unknown as { show: (url: string) => Promise<void> }).show(url), `data:image/jpeg;base64,${buffer.toString("base64")}`);
  };
}
const side = (index: number) => photo(target.slice(index * 9, index * 9 + 9), { x: 105, y: 185, size: 270, light: [1.04, 0.97, 0.86] });

test("scan all six sides with the live camera", async ({ page }) => {
  const show = await fakeCamera(page);
  await page.goto("/scan");
  await page.getByRole("button", { name: "Scan with camera" }).click();
  await expect(page.getByRole("heading", { name: "Show the green side" })).toBeVisible();

  // The wrong side is pointed out and not captured.
  await show(side(5));
  await expect(page.getByText("That’s the blue side. Show the green one.")).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.getByRole("heading", { name: "Show the green side" })).toBeVisible();

  for (const [color, index] of [["green", 2], ["red", 1], ["blue", 5], ["orange", 4], ["white", 0], ["yellow", 3]] as const) {
    await expect(page.getByRole("heading", { name: `Show the ${color} side` })).toBeVisible();
    await show(side(index));
    if (color !== "yellow") await expect(page.getByRole("button", { name: `${color} side, scanned` })).toBeVisible();
  }
  await expect(page.getByText("This cube can be solved.")).toBeVisible();
  expect(await state(page)).toBe(target);
  // The camera must not stay on.
  expect(await page.evaluate(() => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.every((t) => t.readyState === "ended"))).toBe(true);
});

test("the live camera refuses a 4x4 and explains when it is blocked", async ({ page }) => {
  const show = await fakeCamera(page);
  await page.goto("/scan");
  await page.getByRole("button", { name: "Scan with camera" }).click();
  await show(photo(FOUR, { n: 4, x: 60, y: 140, size: 360 }));
  await expect(page.getByRole("alert")).toContainText("Cubik only solves 3×3 cubes");
  await page.getByRole("button", { name: "Close the camera" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); });
  await page.getByRole("button", { name: "Scan with camera" }).click();
  await expect(page.getByRole("alert")).toContainText("isn’t allowed to use the camera");
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("every page loads, is titled and never scrolls sideways", async ({ page }) => {
  for (const [path, heading] of [["/", "Scramble. Explore. Solve."], ["/studio", "Studio"], ["/scan", "Scan your cube"], ["/editor", "Editor"], ["/solve", "This cube is solved"], ["/learn", "Learn the cube"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page).toHaveTitle(/Cubik/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("link", { name: "Scan", exact: true }).click();
  await expect(page).toHaveURL("/scan");
});
