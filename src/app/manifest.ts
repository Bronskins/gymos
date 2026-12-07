import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GymOS",
    short_name: "GymOS",
    description: "Tu gimnasio, en tu bolsillo.",
    lang: "es",
    start_url: "/gyms",
    display: "standalone",
    background_color: "#09090D",
    theme_color: "#09090D",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
