import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Site from "../Site";
import { pageMetadata } from "../../lib/site-pages";

const pages = ["mobile-detailing", "ceramic-coating", "paint-correction", "locations", "stone-oak", "alamo-heights", "the-dominion", "leon-springs", "downtown", "our-work", "reviews", "contact", "about", "book", "appointment", "quote", "manage", "admin", "terms"];

// Each page's own title, description, canonical address and link preview (see
// lib/site-pages). Cam's dashboard and the customer's booking pages are never indexed.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return pageMetadata(slug);
}

export default async function DetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!pages.includes(slug)) notFound();
  return <Site page={slug} />;
}
