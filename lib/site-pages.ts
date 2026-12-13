// What each page is called: its heading and intro on the page, and its title and
// description in search results and link previews. One place, so they stay in step.
import type { Metadata } from "next";
import { depositDollars } from "./booking-catalog";

export const siteUrl = "https://www.camotivedetailing.com";
export const siteName = "Camotive Detailing";
export const homeTitle = "Camotive Detailing | Premium Mobile Detailing in San Antonio";
export const homeDescription = "Schedule convenient mobile detailing and paint protection in Stone Oak, Alamo Heights, The Dominion, Leon Springs, Downtown, and across San Antonio.";
export const previewImage = { url: "/og/camotive-detailing.jpg", width: 1200, height: 630, alt: "Satin orange Mercedes-AMG GT 63 from Camotive's recent work" };

export const areas: [string, string][] = [["stone-oak", "Stone Oak"], ["alamo-heights", "Alamo Heights"], ["the-dominion", "The Dominion"], ["leon-springs", "Leon Springs"], ["downtown", "Downtown San Antonio"]];

// Heading and intro shown at the top of each page.
export const pageCopy: Record<string, [string, string]> = {
  "mobile-detailing": ["Mobile detailing, done properly.", "Hand detailing at your home or workplace, anywhere in San Antonio. Pick the detail that fits your car, then choose an open time."],
  "ceramic-coating": ["Ceramic coating. Lasting protection.", "Careful preparation and a durable ceramic layer for gloss, easier washing and protection that lasts years. Quoted after we see your paint."],
  "paint-correction": ["Bring clarity back to your paint.", "Machine polishing that reduces swirls and haze, tailored to your paint. We assess the finish before quoting."],
  locations: ["Anywhere in San Antonio.", "Camotive is fully mobile, so we come to homes, workplaces and approved locations across the city."],
  "our-work": ["See the details for yourself.", "Recent Camotive washes, interiors, finished vehicles and ceramic coatings."],
  reviews: ["What our customers say.", "Rated 5.0 on Google. Read what our customers say about their detail."],
  about: ["About us.", "Camotive is a mobile detailing business in San Antonio, owned and run by Camron Freeman."],
  contact: ["Let's talk about your vehicle.", "Questions about a service, your location or your paint? Call or text us directly."],
  book: ["Book your detail.", `Choose your detail and add-ons, pick an open time, and pay a $${depositDollars} deposit to confirm it.`],
  quote: ["Request a quote.", "Ceramic coating and paint correction are quoted after we understand your vehicle. Tell us about it and we'll reply within one business day."],
  terms: ["Terms of Service.", "The agreement for every Camotive appointment: deposits, cancellations, pricing and what we each look after."],
  appointment: ["My appointments.", "See every detail you've booked with us, or cancel an upcoming one. We'll email you a code to sign in."],
};
export const areaCopy = (name: string): [string, string] =>
  [`Mobile detailing in ${name}.`, "Professional interior and exterior care at your home or workplace, plus ceramic protection and paint correction by quote."];

// In search results: a title (the site name is added after it) and, where the
// page's intro is too short or too general on its own, a fuller description.
const search: Record<string, [string, string?]> = {
  "mobile-detailing": ["Mobile Car Detailing in San Antonio"],
  "ceramic-coating": ["Ceramic Coating in San Antonio"],
  "paint-correction": ["Paint Correction in San Antonio"],
  locations: ["Service Area Across San Antonio", "Camotive is fully mobile, so we come to homes, workplaces and approved locations across San Antonio, from Stone Oak to Downtown."],
  "our-work": ["Our Work: Detailing Photos and Videos", "Photos and videos of recent Camotive work in San Antonio: washes, interiors, finished vehicles and ceramic coatings."],
  reviews: ["Customer Reviews", "Camotive Detailing is rated 5.0 on Google. Read what San Antonio customers say about their mobile detail."],
  about: ["About Camotive and Owner Camron Freeman"],
  contact: ["Contact Us: Call, Text or Request a Quote", "Questions about a service, your location or your paint? Call or text Camotive at (210) 573-0671, or send a request."],
  book: ["Book a Mobile Detail Online"],
  quote: ["Request a Coating or Correction Quote"],
  terms: ["Terms of Service"],
  appointment: ["My Appointments"],
  manage: ["Manage Your Booking"],
  admin: ["Dashboard"],
};

// Pages kept out of search: a customer's own booking pages and Cam's dashboard.
export const privatePages = ["appointment", "manage", "admin"];
export const publicPages = ["mobile-detailing", "ceramic-coating", "paint-correction", "locations", ...areas.map(([slug]) => slug), "our-work", "reviews", "contact", "about", "book", "quote", "terms"];

const preview = (path: string, title: string, description: string): Metadata["openGraph"] =>
  ({ type: "website", siteName, locale: "en_US", url: path, title, description, images: [previewImage] });

export const homeMetadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: preview("/", siteName, "Premium mobile detailing in San Antonio. Clean cars get attention."),
};

export function pageMetadata(slug: string): Metadata {
  const area = areas.find(([id]) => id === slug)?.[1];
  const [title, description] = area
    ? [`Mobile Detailing in ${area}`, `Mobile detailing in ${area.includes("San Antonio") ? area : `${area}, San Antonio`}, at your home or workplace: interior and exterior care, plus ceramic coating and paint correction by quote.`]
    : [search[slug]?.[0], search[slug]?.[1] ?? pageCopy[slug]?.[1]];
  if (!title) return {};
  if (privatePages.includes(slug)) return { title, robots: { index: false, follow: false } };
  return { title, description, alternates: { canonical: `/${slug}` }, openGraph: preview(`/${slug}`, `${title} | ${siteName}`, description!) };
}
