"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Box sx={{ minHeight: "70dvh", display: "grid", placeContent: "center", justifyItems: "stretch", gap: 4, p: 5 }}>
      <Typography variant="h2" component="h1">This page stopped working</Typography>
      <Typography variant="body2" color="textSecondary">Your cube is saved. Reload this part of the app to carry on.</Typography>
      <Button variant="contained" onClick={reset}>Reload</Button>
    </Box>
  );
}
