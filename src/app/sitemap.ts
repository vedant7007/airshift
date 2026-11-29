import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://airshift-app.vercel.app/", changeFrequency: "hourly", priority: 1 }];
}
