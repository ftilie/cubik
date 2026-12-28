import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { CircleAlert, CircleCheck, Info } from "lucide-react";

const TONES = {
  error: { icon: CircleAlert, color: "error.main" },
  success: { icon: CircleCheck, color: "success.main" },
  info: { icon: Info, color: "text.secondary" },
};

export function Notice({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  const { icon: Icon, color } = TONES[tone];
  return (
    <Box role={tone === "error" ? "alert" : "status"} sx={{ display: "flex", gap: 2.5 }}>
      <Box sx={{ color, pt: "2px", flexShrink: 0 }}><Icon size={17} aria-hidden /></Box>
      <Typography variant="body2" component="div" sx={{ minWidth: 0 }}>{children}</Typography>
    </Box>
  );
}
