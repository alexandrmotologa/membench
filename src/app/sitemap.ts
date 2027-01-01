import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://membench-bay.vercel.app";

  return [
    { url: `${baseUrl}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${baseUrl}/scorecard`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/builder`, changeFrequency: "monthly", priority: 0.8 },
  ];
}
