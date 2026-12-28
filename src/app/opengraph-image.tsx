import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Cubik: scramble, explore, solve";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const logo = await readFile(join(process.cwd(), "public/logo.svg"), "base64");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 64, background: "#1b1b1b", color: "#fff" }}>
        <img src={`data:image/svg+xml;base64,${logo}`} alt="" width={300} height={300} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 128, letterSpacing: -6 }}>Cubik</div>
          <div style={{ fontSize: 40, color: "#a6a6a6" }}>Scramble. Explore. Solve.</div>
        </div>
      </div>
    ),
    size,
  );
}
