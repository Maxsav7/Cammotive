import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/site-pages";

// Search engines may read every page; the API is for the site itself. Private pages
// aren't blocked here: they carry noindex, which Google can only see by fetching them.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${siteUrl}/sitemap.xml` };
}
