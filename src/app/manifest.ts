import type { MetadataRoute } from "next";

/** Lets people add AirShift to their home screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AirShift: smog season planner",
    short_name: "AirShift",
    description:
      "Live hourly smog forecast for your city and a cleaner plan for your family's day.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f4f1",
    theme_color: "#0d5c4f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
