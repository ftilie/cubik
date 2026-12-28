import Box from "@mui/material/Box";
import { size } from "@/theme/tokens";
import { fillIn } from "./fill-in";

interface Props {
  stage: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Cube in the middle, controls on the right. Stacks into one column on small screens. */
export function Workspace({ stage, footer, children }: Props) {
  return (
    <Box
      sx={{
        display: "grid",
        minHeight: "100%",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: `minmax(0, 1fr) ${size.panel}px` },
        gridTemplateRows: { xs: "auto auto 1fr", md: "minmax(0, 1fr) auto" },
        height: { md: "100dvh" },
      }}
    >
      <Box sx={{ position: "relative", height: { xs: "44svh", md: "auto" }, minHeight: { xs: 260, md: 0 } }}>{stage}</Box>
      <Box
        component="section"
        aria-label="Controls"
        sx={{
          gridColumn: { md: 2 }, gridRow: { xs: 3, md: "1 / 3" }, overflowY: { md: "auto" },
          bgcolor: "background.paper", borderStyle: "solid", borderWidth: { xs: "1px 0 0", md: "0 0 0 1px" }, borderColor: "divider",
          p: { xs: 5, md: 6 }, display: "flex", flexDirection: "column", gap: 6, ...fillIn,
        }}
      >
        {children}
      </Box>
      <Box sx={{ gridRow: 2, minWidth: 0 }}>{footer}</Box>
    </Box>
  );
}
