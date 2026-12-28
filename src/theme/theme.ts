"use client";

import { createTheme } from "@mui/material/styles";
import { colors, duration, easing, radius, size } from "./tokens";

const palette = (mode: "light" | "dark") => {
  const c = colors[mode];
  return {
    primary: { main: c.accent, contrastText: c.onAccent },
    success: { main: c.success },
    error: { main: c.error },
    warning: { main: c.warning },
    text: { primary: c.text, secondary: c.textMuted, disabled: c.textDisabled },
    background: { default: c.body, paper: c.surface },
    divider: c.border,
    action: { hover: c.hover, selected: c.hover },
  };
};

const rem = (px: number) => `${px / 16}rem`;

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "data" },
  colorSchemes: { light: { palette: palette("light") }, dark: { palette: palette("dark") } },
  shape: { borderRadius: radius.element },
  spacing: 4,
  transitions: {
    duration: { shortest: duration.fast, shorter: duration.fast, short: duration.fast, standard: duration.medium },
    easing: { easeInOut: easing, easeOut: easing },
  },
  typography: {
    fontFamily: "var(--font-sans), system-ui, sans-serif",
    h1: { fontSize: `clamp(${rem(35)}, 5vw, ${rem(56)})`, fontWeight: 500, lineHeight: 1.05, letterSpacing: "-0.035em" },
    h2: { fontSize: rem(24), fontWeight: 600, lineHeight: 1.33, letterSpacing: "-0.02em" },
    h3: { fontSize: rem(17), fontWeight: 600, lineHeight: 1.41, letterSpacing: "-0.01em" },
    h4: { fontSize: rem(14), fontWeight: 600, lineHeight: 1.43 },
    body1: { fontSize: rem(17), lineHeight: 1.5 },
    body2: { fontSize: rem(14), lineHeight: 1.5 },
    caption: { fontSize: rem(12), lineHeight: 1.5 },
    button: { fontSize: rem(14), fontWeight: 500, textTransform: "none", letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        "html, body": { height: "100%" },
        body: { WebkitFontSmoothing: "antialiased", overscrollBehavior: "none" },
        "@media (prefers-reduced-motion: reduce)": {
          "*, *::before, *::after": { transitionDuration: "0.01ms !important", animation: "none !important" },
        },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: {
        root: {
          "&:focus-visible": { outline: "2px solid currentColor", outlineOffset: 2 },
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          minHeight: size.control,
          borderRadius: radius.element,
          paddingInline: 14,
          "@media (pointer: coarse)": { minHeight: size.controlTouch },
        },
        outlined: ({ theme }) => ({
          borderColor: theme.vars.palette.divider,
          "&:hover": { borderColor: theme.vars.palette.text.disabled, backgroundColor: theme.vars.palette.action.hover },
        }),
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          width: size.control,
          height: size.control,
          borderRadius: radius.element,
          color: theme.vars.palette.text.primary,
          "@media (pointer: coarse)": { width: size.controlTouch, height: size.controlTouch },
        }),
      },
    },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: "none" } } },
    MuiDialog: {
      styleOverrides: { paper: ({ theme }) => ({ borderRadius: radius.container, border: `1px solid ${theme.vars.palette.divider}` }) },
    },
    MuiTooltip: { defaultProps: { enterDelay: 400 } },
    MuiLinearProgress: { styleOverrides: { root: { height: 3, borderRadius: radius.full } } },
    MuiToggleButton: {
      styleOverrides: {
        root: { minHeight: size.control, textTransform: "none", paddingInline: 12, "@media (pointer: coarse)": { minHeight: size.controlTouch } },
      },
    },
  },
});
