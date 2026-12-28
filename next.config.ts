import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // The badge would sit on top of the mobile navigation. Errors still show.
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
};

export default config;
