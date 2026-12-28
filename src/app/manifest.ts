import type { MetadataRoute } from "next";
import { colors } from "@/theme/tokens";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cubik",
    short_name: "Cubik",
    description: "3D Rubik's Cube playground, scanner and solver",
    start_url: "/",
    display: "standalone",
    background_color: colors.dark.body,
    theme_color: colors.dark.body,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
