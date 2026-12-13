import type { MetadataRoute } from "next";
import { publicPages, siteUrl } from "../lib/site-pages";

// Every public page, so Google finds them all (private pages are left out).
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl}/` }, ...publicPages.map(slug => ({ url: `${siteUrl}/${slug}` }))];
}
