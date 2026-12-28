import Box from "@mui/material/Box";
import { size } from "@/theme/tokens";
import { Logo } from "./logo";

/** Branded loading state, shared by every route and by the 3D cube. */
export function LoadingScreen({ label = "Loading", fill = false }: { label?: string; fill?: boolean }) {
  return (
    <Box
      role="status"
      aria-label={label}
      sx={{
        display: "grid", placeItems: "center",
        ...(fill ? { position: "absolute", inset: 0 } : { minHeight: { xs: `calc(100dvh - ${size.header + size.bottomNav}px)`, md: "100dvh" } }),
        // Stay out of the way unless the wait is long enough to notice.
        animation: "cubik-appear 200ms 250ms backwards",
        "@keyframes cubik-appear": { from: { opacity: 0 } },
        // The three faces of the logo light up in turn.
        "& path": { animation: "cubik-pulse 1.2s ease-in-out infinite" },
        "& path:nth-of-type(2)": { animationDelay: "0.2s" },
        "& path:nth-of-type(3)": { animationDelay: "0.4s" },
        "@keyframes cubik-pulse": { "0%, 60%, 100%": { opacity: 1 }, "30%": { opacity: 0.25 } },
      }}
    >
      <Logo size={56} />
    </Box>
  );
}
