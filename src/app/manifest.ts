import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest — makes the app installable to the iOS home
// screen and launch full-screen (standalone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Drobe",
    short_name: "Drobe",
    description: "Scan your clothes and build work-appropriate outfits.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f7",
    theme_color: "#1a1a1a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
