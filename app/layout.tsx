import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import "./globals.css";
import { socials } from "./SocialLinks";
import { areas, homeDescription, homeTitle, previewImage, siteName, siteUrl } from "../lib/site-pages";

// Defaults for every page; each page sets its own title, description, canonical
// address and link preview (lib/site-pages).
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: homeTitle, template: `%s | ${siteName}` },
  description: homeDescription,
  openGraph: { type: "website", siteName, locale: "en_US", title: siteName, description: "Premium mobile detailing in San Antonio. Clean cars get attention.", images: [previewImage] },
  twitter: { card: "summary_large_image", images: [previewImage] },
};

// The business, for Google: name, phone, where it works and its profiles. No street
// address (it's mobile), no opening hours or ratings (not stated on the site).
const business = {
  "@context": "https://schema.org",
  "@type": "AutomotiveBusiness",
  name: siteName,
  url: `${siteUrl}/`,
  telephone: "+1-210-573-0671",
  description: homeDescription,
  image: `${siteUrl}${previewImage.url}`,
  logo: `${siteUrl}/icon.png`,
  address: { "@type": "PostalAddress", addressLocality: "San Antonio", addressRegion: "TX", addressCountry: "US" },
  areaServed: [{ "@type": "City", name: "San Antonio, TX" }, ...areas.map(([, name]) => ({ "@type": "Place", name: name.includes("San Antonio") ? name : `${name}, San Antonio, TX` }))],
  sameAs: socials.map(({ href }) => href),
};

export const viewport: Viewport = { themeColor: "#121117" };

// Every page is rendered per request, so each gets a fresh script nonce (see proxy.ts).
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  // Every script tag carries this request's nonce (proxy.ts), the business details too.
  const nonce = /'nonce-([^']+)'/.exec((await headers()).get("content-security-policy") ?? "")?.[1];
  return <html lang="en"><head><link rel="preload" href="/fonts/archivo-wdth.woff2" as="font" type="font/woff2" crossOrigin="" /></head><body><script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, "\\u003c") }} />{children}</body></html>;
}
