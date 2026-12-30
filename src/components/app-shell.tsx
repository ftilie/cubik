"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useColorScheme } from "@mui/material/styles";
import { Box as Cube, Camera, GraduationCap, ListChecks, Moon, Paintbrush, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { CubeStage } from "@/features/cube/components/cube-stage";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { solver } from "@/features/solver/client";
import { usePreferences } from "@/lib/preferences";
import { size } from "@/theme/tokens";
import { Logo } from "./logo";

const NAV = [
  { href: "/studio", label: "Studio", icon: Cube },
  { href: "/scan", label: "Scan", icon: Camera },
  { href: "/editor", label: "Editor", icon: Paintbrush },
  { href: "/solve", label: "Solve", icon: ListChecks },
  { href: "/learn", label: "Learn", icon: GraduationCap },
];

function ThemeToggle() {
  const { mode, systemMode, setMode } = useColorScheme();
  const dark = (mode === "system" ? systemMode : mode) === "dark";
  const label = "Switch between light and dark";
  return (
    <Tooltip title={label}>
      <IconButton aria-label={label} onClick={() => setMode(dark ? "light" : "dark")} disabled={!mode}>
        {mode && dark ? <Sun size={18} /> : <Moon size={18} />}
      </IconButton>
    </Tooltip>
  );
}

const Brand = () => (
  <ButtonBase component={Link} href="/" aria-label="Cubik home" sx={{ gap: 2.5, borderRadius: 1, p: 1 }}>
    <Logo />
    <Typography component="span" sx={{ fontSize: 18, fontWeight: 600, letterSpacing: "-0.03em" }}>Cubik</Typography>
  </ButtonBase>
);

function NavLink({ href, label, icon: Icon, compact }: (typeof NAV)[number] & { compact?: boolean }) {
  const active = usePathname() === href;
  return (
    <ButtonBase
      component={Link}
      href={href}
      aria-current={active ? "page" : undefined}
      sx={{
        color: active ? "text.primary" : "text.secondary",
        transition: "background-color 125ms, color 125ms",
        ...(compact
          ? { flex: 1, flexDirection: "column", gap: 0.5, fontSize: 11, fontWeight: active ? 600 : 500 }
          : {
              justifyContent: "flex-start", gap: 3, px: 3, height: size.control, borderRadius: 1, fontSize: 14, fontWeight: 500,
              bgcolor: active ? "action.selected" : undefined, "&:hover": { bgcolor: "action.hover", color: "text.primary" },
            }),
      }}
    >
      <Icon size={compact ? 20 : 17} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
      {label}
    </ButtonBase>
  );
}

/**
 * Every page opens at the top. Next.js only scrolls until some of the new page is visible, which
 * can leave the cube above the screen. This runs before the cube measures where to fly to.
 */
function useStartAtTop() {
  const path = usePathname();
  const shown = useRef(path);
  useLayoutEffect(() => {
    // Reloading keeps the browser's own position.
    if (shown.current === path) return;
    shown.current = path;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [path]);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  useStartAtTop();
  useEffect(() => {
    void useCubeStore.persist.rehydrate();
    void usePreferences.persist.rehydrate();
    // Build the solver's tables early, but not while the page is still loading.
    const id = setTimeout(() => solver.start(), 1200);
    return () => clearTimeout(id);
  }, []);

  return (
    <Box sx={{ display: { xs: "block", md: "grid" }, gridTemplateColumns: `${size.sidebar}px minmax(0, 1fr)`, minHeight: "100dvh" }}>
      <Box
        component="aside"
        sx={{
          display: { xs: "none", md: "flex" }, flexDirection: "column", gap: 6, p: 4,
          position: "sticky", top: 0, height: "100dvh", borderRight: 1, borderColor: "divider",
        }}
      >
        <Box sx={{ px: 1 }}><Brand /></Box>
        <Box component="nav" aria-label="Main" sx={{ display: "grid", gap: 0.5 }}>
          {NAV.map((item) => <NavLink key={item.href} {...item} />)}
        </Box>
        <Box sx={{ mt: "auto" }}><ThemeToggle /></Box>
      </Box>

      <Box
        component="header"
        sx={{ display: { xs: "flex", md: "none" }, alignItems: "center", justifyContent: "space-between", px: 4, height: size.header }}
      >
        <Brand />
        <ThemeToggle />
      </Box>

      <Box component="main" sx={{ minWidth: 0, pb: { xs: `calc(${size.bottomNav}px + env(safe-area-inset-bottom))`, md: 0 } }}>{children}</Box>
      <CubeStage />

      <Box
        component="nav"
        aria-label="Main"
        sx={{
          display: { xs: "flex", md: "none" }, position: "fixed", insetInline: 0, bottom: 0, zIndex: "appBar",
          height: `calc(${size.bottomNav}px + env(safe-area-inset-bottom))`, pb: "env(safe-area-inset-bottom)",
          bgcolor: "background.paper", borderTop: 1, borderColor: "divider",
        }}
      >
        {NAV.map((item) => <NavLink key={item.href} {...item} compact />)}
      </Box>
    </Box>
  );
}
