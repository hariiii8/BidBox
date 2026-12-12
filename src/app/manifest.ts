import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BidBox — Live Multiplayer Auction & Draft",
    short_name: "BidBox",
    description: "Real-time multiplayer auction, movie crew draft, and keep-or-cut party game.",
    start_url: "/",
    display: "fullscreen",
    background_color: "#0b0d13",
    theme_color: "#0b0d13",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}