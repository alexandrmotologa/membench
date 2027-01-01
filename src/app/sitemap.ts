import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://membench.vercel.app/", changeFrequency: "monthly", priority: 1 },
    { url: "https://membench.vercel.app/scorecard", changeFrequency: "monthly", priority: 0.9 },
    { url: "https://membench.vercel.app/builder", changeFrequency: "monthly", priority: 0.8 },
  ];
}
