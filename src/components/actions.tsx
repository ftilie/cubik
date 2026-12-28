import Box from "@mui/material/Box";

/** A group of buttons: stacked at full width on phones, side by side from tablets up. */
export function Actions({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: { xs: "grid", sm: "flex" }, gridTemplateColumns: "minmax(0, 1fr)", flexWrap: "wrap", gap: 2, width: "100%" }}>
      {children}
    </Box>
  );
}
