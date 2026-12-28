// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RouteLoading } from "@/components/route-loading";
import { theme } from "@/theme/theme";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
afterEach(cleanup);

it.each(["/studio", "/scan", "/editor", "/solve"])("%s keeps the side panel in place with a skeleton", (route) => {
  path = route;
  const { container } = render(<ThemeProvider theme={theme}><RouteLoading /></ThemeProvider>);
  expect(screen.getByRole("region", { name: "Controls" }).querySelectorAll(".MuiSkeleton-root").length).toBeGreaterThan(3);
  expect(container.querySelector("[role=status]")).toBeInTheDocument();
});
