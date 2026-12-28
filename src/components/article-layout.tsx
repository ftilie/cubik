import Box from "@mui/material/Box";
import { fillIn } from "./fill-in";

/** Text on the left, with the cube alongside. On phones the cube stays pinned above. */
export function ArticleLayout({ stage, children }: { stage?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { md: "minmax(0, 1fr) minmax(320px, 42%)" } }}>
      <Box sx={{ gridColumn: { md: 2 }, gridRow: 1, position: "sticky", top: 0, zIndex: 1, height: { xs: "32svh", md: "100dvh" }, bgcolor: "background.default", borderStyle: "solid", borderWidth: { xs: "0 0 1px", md: "0 0 0 1px" }, borderColor: "divider" }}>
        {stage}
      </Box>
      <Box sx={{ gridColumn: { md: 1 }, gridRow: { md: 1 }, px: { xs: 5, md: 12 }, py: { xs: 8, md: 14 }, display: "grid", gap: 14, "& > *": { maxWidth: 600, width: "100%", justifySelf: "center" } }}>
        <Box sx={{ display: "grid", gap: 14, ...fillIn }}>{children}</Box>
      </Box>
    </Box>
  );
}
