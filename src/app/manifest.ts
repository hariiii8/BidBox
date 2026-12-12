import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BidBox — Live Multiplayer Draft",
    short_name: "BidBox",
    description: "Real-time multiplayer auction, movie crew draft, and keep-or-cut party game.",
    start_url: "/",
    display: "standalone",
    background_color: "#090b10",
    theme_color: "#0a84ff",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}