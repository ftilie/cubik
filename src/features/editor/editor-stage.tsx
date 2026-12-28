import Box from "@mui/material/Box";
import { fillIn } from "@/components/fill-in";

/** The cube above its flat net. On phones the net is in the panel instead. */
export function EditorStage({ cube, net }: { cube: React.ReactNode; net?: React.ReactNode }) {
  return (
    <Box sx={{ position: "absolute", inset: 0, display: "grid", gridTemplateRows: { xs: "1fr", md: "minmax(0, 1fr) auto" } }}>
      <Box sx={{ position: "relative" }}>{cube}</Box>
      <Box sx={{ display: { xs: "none", md: "block" }, p: 6, pt: 2, ...fillIn }}>{net}</Box>
    </Box>
  );
}
