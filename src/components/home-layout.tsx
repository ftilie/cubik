import Box from "@mui/material/Box";
import { size } from "@/theme/tokens";
import { fillIn } from "./fill-in";

/** The opening words beside a large cube. On phones the cube is on top. */
export function HomeLayout({ stage, children }: { stage: React.ReactNode; children?: React.ReactNode }) {
  return (
    <Box sx={{ display: "grid", minHeight: { xs: `calc(100dvh - ${size.header + size.bottomNav}px - env(safe-area-inset-bottom))`, md: "100dvh" }, gridTemplateRows: { xs: "minmax(280px, 1fr) auto", md: "1fr" }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 6fr)" }, alignItems: "center" }}>
      <Box sx={{ position: "relative", height: { xs: "100%", md: "100dvh" }, gridColumn: { md: 2 } }}>{stage}</Box>
      <Box sx={{ gridColumn: { md: 1 }, gridRow: { md: 1 }, px: { xs: 5, md: 12 }, pb: { xs: 5, md: 0 }, display: "grid", gap: 5, ...fillIn }}>{children}</Box>
    </Box>
  );
}
