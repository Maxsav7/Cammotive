import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { before, after, test } from "node:test";

const origin = "http://127.0.0.1:4179";
const useNext = process.env.TEST_RUNTIME === "next";
let server;
let logs = "";

before(async () => {
  // Cloudflare modules require workerd rather than Node's ESM loader.
  server = spawn(process.execPath, useNext ? ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "4179"] : [
    "node_modules/wrangler/bin/wrangler.js", "dev",
    "--config", "dist/server/wrangler.json", "--local",
    "--ip", "127.0.0.1", "--port", "4179", "--inspector-port", "0",
  ], { env: { ...process.env, BOOKING_ENABLED: "false", CLOUDFLARE_D1_API_TOKEN: "", CI: "true", WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", chunk => { logs += chunk; });
  server.stderr.on("data", chunk => { logs += chunk; });
  server.on("error", error => { logs += error.message; });
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw new Error(`Preview exited: ${logs}`);
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch { /* Wait for runtime startup. */ }
    await delay(250);
  }
  throw new Error(`Preview did not become ready: ${logs}`);
}, { timeout: 180000 });

after(async () => {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise(resolve => server.once("exit", resolve));
  server.kill("SIGTERM");
  const fallback = setTimeout(() => server.kill("SIGKILL"), 5000);
  await exited;
  clearTimeout(fallback);
});

async function html(path) {
  const response = await fetch(`${origin}${path}`);
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  return response.text();
}

test("homepage renders Camotive branding, McLaren hero, and booking navigation", async () => {
  const page = await html("/");
  assert.match(page, /Camotive Detailing/);
  assert.match(page, /work\/mclaren-hero\.jpg/);
  assert.match(page, /href="\/book"/);
  assert.match(page, /href="\/our-work"/);
  assert.doesNotMatch(page, /Your site is taking shape|Building your site/);
});

test("all supported customer pages render", async () => {
  for (const route of ["mobile-detailing", "ceramic-coating", "paint-correction", "locations", "stone-oak", "alamo-heights", "the-dominion", "leon-springs", "downtown", "our-work", "reviews", "contact", "book", "appointment"]) {
    assert.match(await html(`/${route}`), /Camotive/);
  }
});

test("services are described plainly, as a team, with no tint and no repeated photos", async () => {
  const page = await html("/");
  for (const id of ["story-exterior", "story-interior", "story-correction", "story-coating"]) {
    assert.match(page, new RegExp(`id="${id}"`));
    assert.match(page, new RegExp(`href="#${id}"`));
  }
  assert.doesNotMatch(page, /tint/i);
  const photos = [...page.matchAll(/src="\/work\/([a-z0-9-]+)\.jpg"/g)].map(m => m[1]);
  assert.equal(new Set(photos).size, photos.length, `repeated photo on the homepage: ${photos}`);
});

test("customer-facing pages never name an individual", async () => {
  for (const route of ["", "mobile-detailing", "ceramic-coating", "paint-correction", "book", "quote", "contact", "reviews", "appointment", "locations"]) {
    assert.doesNotMatch(await html(`/${route}`), /\bCam\b/, `/${route} mentions Cam`);
  }
});

test("gallery exposes 34 distinct photos in a carousel and three opt-in video players, one Lamborghini foam wash", async () => {
  const page = await html("/our-work");
  assert.equal((page.match(/aria-label="View full photo:/g) ?? []).length, 34);
  assert.match(page, /aria-roledescription="carousel"/);
  const full = [...page.matchAll(/<a href="\/work\/([a-z0-9-]+)\.(?:jpg|webp)"[^>]*aria-label="View full photo:/g)].map(m => m[1]);
  assert.equal(new Set(full).size, 34, "every photo is different");
  assert.equal((page.match(/<video\b/g) ?? []).length, 3);
  assert.equal((page.match(/<video[^>]*aria-label="Lamborghini/g) ?? []).length, 1);
  assert.doesNotMatch(page, /<video[^>]*autoplay/i);
  for (const path of ["mclaren-hero.jpg", "mclaren-interior.jpg", "detail-2282.mp4", "detail-2278.mp4", "mach-e-front.jpg", "mach-e-ceramic.mp4", "glass-coating.mp4", "amg-gt63-side.webp", "amg-gt63-side-600.webp", "jeep-392-dash-600.webp", "chevrolet-rear-seats.webp"]) {
    const response = await fetch(`${origin}/work/${path}`, { method: "HEAD" });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", /image\/jpeg|image\/webp|video\/mp4/);
  }
});

test("no customer page shows the same photo twice", async () => {
  for (const route of ["", "mobile-detailing", "ceramic-coating", "paint-correction", "locations", "stone-oak", "our-work", "reviews", "contact", "book", "quote", "appointment"]) {
    const photos = [...(await html(`/${route}`)).matchAll(/src="\/work\/([a-z0-9-]+?)(?:-600)?\.(?:jpg|webp)"/g)].map(m => m[1]);
    const repeated = photos.filter((photo, i) => photos.indexOf(photo) !== i);
    assert.deepEqual(repeated, [], `/${route} repeats ${repeated}`);
  }
});

// What Google and link previews see.
const site = "https://www.camotivedetailing.com";
const publicPaths = ["/", "/mobile-detailing", "/ceramic-coating", "/paint-correction", "/locations", "/stone-oak", "/alamo-heights", "/the-dominion", "/leon-springs", "/downtown", "/our-work", "/reviews", "/contact", "/about", "/book", "/quote", "/terms"];
const decode = text => text.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

test("every public page has its own title, description and canonical address, and a link preview with a picture", async () => {
  const titles = new Set(), descriptions = new Set();
  for (const path of publicPaths) {
    const page = await html(path);
    const title = decode(page.match(/<title>([^<]+)<\/title>/)?.[1] ?? "");
    const description = decode(page.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "");
    assert.ok(title && !titles.has(title), `${path}: its own title (${title})`);
    assert.ok(description && !descriptions.has(description), `${path}: its own description`);
    titles.add(title); descriptions.add(description);
    assert.ok(title.length <= 65, `${path}: title fits in a search result (${title.length})`);
    assert.ok(description.length >= 70 && description.length <= 160, `${path}: description fits in a search result (${description.length})`);
    assert.match(page, new RegExp(`<link rel="canonical" href="${site}${path === "/" ? "/?" : path}"`), `${path}: canonical`);
    assert.match(page, new RegExp(`<meta property="og:image" content="${site}/og/[a-z0-9-]+\\.jpg"`), `${path}: preview picture`);
    assert.match(page, /<meta property="og:title" content="[^"]+"/, `${path}: preview title`);
    assert.match(page, /<meta name="twitter:card" content="summary_large_image"/, `${path}: large preview`);
  }
});

// Width and height of a PNG (IHDR) or of the first image in an ICO directory, the one Next.js
// declares in the link tag's sizes attribute.
const imageSize = bytes => bytes.subarray(0, 4).toString("hex") === "89504e47"
  ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
  : [bytes[6] || 256, bytes[7] || 256];
const icoSizes = bytes => Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => bytes[6 + 16 * i] || 256);

// Google shows one favicon per hostname, read from the home page's link tags: square, at least
// 8px and ideally over 48px, crawlable, at a stable address (developers.google.com/search/docs/
// appearance/favicon-in-search). Browser tabs use the same files.
test("the home page's icons are the Camotive logo files, square, at least 48px, and served as images", async () => {
  const page = await html("/");
  const links = [...page.matchAll(/<link\b[^>]*\brel="(icon|shortcut icon|apple-touch-icon)"[^>]*>/g)].map(([tag, rel]) => ({
    rel, href: /href="([^"]+)"/.exec(tag)?.[1] ?? "", sizes: /sizes="([^"]+)"/.exec(tag)?.[1] ?? "",
  }));
  assert.deepEqual(links.map(({ rel, href, sizes }) => `${rel} ${href.split("?")[0]} ${sizes}`).sort(),
    ["apple-touch-icon /apple-icon.png 180x180", "icon /favicon.ico 48x48", "icon /icon.png 192x192"]);
  for (const { href, sizes } of links) {
    const response = await fetch(`${origin}${href}`);
    assert.equal(response.status, 200, href);
    assert.match(response.headers.get("content-type") ?? "", /^image\//, href);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(imageSize(bytes).join("x"), sizes, `${href} is really ${sizes}`);
    if (href.startsWith("/favicon.ico")) assert.deepEqual(icoSizes(bytes), [48, 32, 16], "favicon.ico holds tab sizes, largest first");
    if (href.startsWith("/apple-icon.png")) assert.equal(bytes[25], 2, "apple-touch-icon is opaque RGB (iOS turns transparency black)");
  }
  // Crawlers also ask for /favicon.ico directly, without reading the page.
  const bare = await fetch(`${origin}/favicon.ico`);
  assert.equal(bare.status, 200);
  assert.equal(imageSize(Buffer.from(await bare.arrayBuffer())).join("x"), "48x48");
  assert.doesNotMatch(page, /vercel\.svg|next\.svg|vercel\.com\/favicon/i, "no default Vercel or Next.js icons");
});

test("robots.txt lets search engines in, keeps them out of the API, and points to the sitemap", async () => {
  const response = await fetch(`${origin}/robots.txt`);
  assert.equal(response.status, 200);
  const robots = await response.text();
  assert.match(robots, /User-Agent: \*/i);
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, new RegExp(`Sitemap: ${site}/sitemap\\.xml`));
  // Private pages are kept out by noindex, which Google can only read if it may fetch them.
  assert.doesNotMatch(robots, /Disallow: \/(admin|manage|appointment)/);
});

test("the sitemap lists every public page and none of the private ones", async () => {
  const response = await fetch(`${origin}/sitemap.xml`);
  assert.equal(response.status, 200);
  const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/\/$/, ""));
  assert.deepEqual(urls.sort(), publicPaths.map(path => `${site}${path}`.replace(/\/$/, "")).sort());
});

test("Google gets the business details: name, phone, service area and profiles", async () => {
  const page = await html("/");
  const block = page.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(block, "structured data on the home page");
  const business = JSON.parse(block);
  assert.equal(business["@type"], "AutomotiveBusiness");
  assert.equal(business.name, "Camotive Detailing");
  assert.equal(business.url, `${site}/`);
  assert.equal(business.telephone, "+1-210-573-0671");
  assert.match(JSON.stringify(business.areaServed), /San Antonio/);
  for (const profile of ["https://www.instagram.com/camotivedetailing/", "https://www.tiktok.com/@camotivedetailing"]) assert.ok(business.sameAs.includes(profile), profile);
  assert.doesNotMatch(block, /</, "nothing in it can close the script tag");
});

// The text a search engine or screen reader gets from the HTML: block elements break words, inline ones
// (links, buttons, spans) don't, so two links side by side read as one word unless there's a space.
const pageText = page => decode(page
  .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<\/?(?:div|p|h[1-6]|li|ul|ol|nav|section|article|header|footer|main|aside|figure|figcaption|form|fieldset|legend|label|table|tr|td|th|br|hr|dl|dt|dd|blockquote|details|summary|option|select|textarea|title)\b[^>]*>/gi, " ")
  .replace(/<[^>]*>/g, ""));
const realWords = new Set(["TikTok", "TikTok.", "McLaren", "ClearVision.", "pH-neutral"]);

test("no two words run together in any page's text (Google showed 'Book a detailCall')", async () => {
  for (const path of [...publicPaths, "/appointment"]) {
    const joined = [...pageText(await html(path)).matchAll(/\S*(?:[a-z0-9)][A-Z(]|[a-z][0-9($]|[.!?][A-Z])\S*/g)]
      .map(([word]) => word).filter(word => !realWords.has(word));
    assert.deepEqual(joined, [], `${path}: words run together`);
  }
});

test("Instagram and TikTok are easy to find: home page, right under the Our Work photos, phone menu and footer", async () => {
  const instagram = 'href="https://www.instagram.com/camotivedetailing/"', tiktok = 'href="https://www.tiktok.com/@camotivedetailing"';
  const count = (page, href) => page.split(href).length - 1;
  const band = page => page.match(/<section[^>]*class="[^"]*follow-band[^"]*"[\s\S]*?<\/section>/)?.[0] ?? "";
  const home = await html("/");
  assert.ok(band(home).includes(instagram) && band(home).includes(tiktok), "home page follow band");
  assert.ok(home.indexOf("follow-band") < home.indexOf('class="section convenience"'), "near the top of the home page");
  const work = await html("/our-work");
  assert.ok(band(work).includes(instagram) && band(work).includes(tiktok), "Our Work follow band");
  assert.ok(work.indexOf('aria-roledescription="carousel"') < work.indexOf("follow-band") && work.indexOf("follow-band") < work.indexOf("work-videos"), "right under the photos");
  const about = await html("/about");
  assert.ok(count(about, instagram) >= 2 && count(about, tiktok) >= 2, "phone menu and footer on every page");
  for (const [, inside] of home.matchAll(/<a[^>]*href="https:\/\/www\.(?:instagram|tiktok)\.com[^"]*"[^>]*>([\s\S]*?)<\/a>/g))
    assert.match(inside, /opens in a new tab/, "says it opens a new tab");
});

test("Reviews in the navigation goes straight to the Google profile", async () => {
  const page = await html("/");
  const reviewLinks = [...page.matchAll(/<a[^>]*href="([^"]*)"[^>]*>Reviews(?:<span[^>]*>[^<]*<\/span>)?<\/a>/g)].map(m => m[1]);
  assert.ok(reviewLinks.length >= 2, `expected header and footer Reviews links, found ${reviewLinks.length}`);
  for (const href of reviewLinks) assert.match(href, /ludocid=11765857279964552273/, `Reviews link points to ${href}`);
});

test("Google links open the profile without a forced review form", async () => {
  const page = await html("/reviews");
  assert.match(page, /ludocid=11765857279964552273/);
  assert.doesNotMatch(page, /writereview|review\/create|elfsightcdn/);
});

test("inner pages show a breadcrumb trail naming the current page", async () => {
  const expected = { "our-work": ["Our Work"], "ceramic-coating": ["Ceramic Coating"], contact: ["Contact"], "stone-oak": ["Service area", "Stone Oak"] };
  for (const [route, trail] of Object.entries(expected)) {
    const page = await html(`/${route}`);
    const nav = page.match(/<nav[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, `/${route} has no breadcrumb`);
    assert.match(nav, /href="\/"[^>]*>Home</);
    assert.match(nav, new RegExp(`aria-current="page"[^>]*>${trail.at(-1)}<`));
    if (trail.length > 1) assert.match(nav, new RegExp(`href="/locations"[^>]*>${trail[0]}<`));
    assert.doesNotMatch(page, />Home \/</);
  }
});

test("unknown pages return 404", async () => {
  assert.equal((await fetch(`${origin}/not-a-camotive-page`)).status, 404);
});

test("unconfigured booking fails closed on either runtime", async () => {
  const json = { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" };
  for (const [path, options] of [["/api/appointments", json], ["/api/stripe/webhook", json], ["/api/account/code", json], ["/api/account/session", json],
    ["/api/account/appointments", { method: "GET" }], ["/api/checkout?session_id=cs_test_aaaaaaaaaaaa", { method: "GET" }]]) {
    const response = await fetch(`${origin}${path}`, options);
    assert.equal(response.status, 503, path);
    const body = await response.json();
    assert.match(body.error, /temporarily unavailable/);
    assert.equal(body.confirmationCode, undefined);
  }
});

// The website terms are the same agreement as Cam's printed Terms & Policies Agreement: same sections,
// same clauses. Only the printed form's "sign below" and opt-out box become their online equivalents.
test("the Terms of Service page carries the Terms & Policies Agreement, section by section", async () => {
  const text = pageText(await html("/terms")).replace(/\s+/g, " ");
  const titles = ["Who we are and this agreement", "Services and prices", "What to expect from results", "Booking, deposit, and payment",
    "Cancelling or changing your appointment", "If we need to cancel or reschedule", "Arrival windows and timing", "Your responsibilities",
    "Personal belongings", "Vehicle condition and existing damage", "Service concerns, damage, and liability", "Photos and videos",
    "Your information", "Disputes and Texas law", "Changes to these terms", "Contact us"];
  let from = text.indexOf("The short version");
  titles.forEach((title, i) => {
    const at = text.indexOf(`${i + 1} ${title}`, from);
    assert.ok(at > from, `section ${i + 1} "${title}" in order`);
    from = at;
  });
  for (const clause of [
    "Effective December 12, 2026",
    "If we cancel, choose a full deposit refund or transfer to a new appointment.",
    "This summary is for convenience. The full terms below govern your appointment.",
    "We will make these terms available before you accept them. You accept by checking the online agreement box, signing a printed copy of this agreement, confirming agreement by text or phone, or authorizing us to begin after receiving these terms.",
    "Additional work may increase the price.",
    "vehicles beyond maintenance condition require Full or Premium Detail pricing, subject to your approval before work begins.",
    "results depend on paint thickness and condition and do not guarantee perfect paint.",
    "Your deposit is credited toward the total service price.",
    "If you cancel, the $50 deposit is non-refundable, subject to applicable law.",
    "Morning 8–11 AM", "Afternoon 12–3 PM", "Evening 4–8 PM",
    "To the extent permitted by law and subject to section 11, we are not responsible for belongings left in the vehicle",
    "you accept risks arising from those pre-existing conditions. This does not override the protections in section 11.",
    "These reporting periods support prompt resolution and do not waive legal rights or shorten a legally applicable claim period.",
    "including applicable Texas consumer protections, or limits liability for our gross negligence or willful misconduct.",
    "This does not prevent condition documentation.",
    "To the extent permitted by applicable law, disputes will be handled in the courts of Bexar County, Texas, including justice (small claims) court.",
    "The effective date identifies the version, and each booking is governed by the version accepted when it was made.",
  ]) assert.ok(text.includes(clause), clause);
  assert.doesNotMatch(text, /sign(ing)? below|opt-out below/, "no references to a signature form that isn't on the page");
});

test("pages enforce a script policy with a fresh nonce on every request", async () => {
  for (const path of ["/", "/book", "/admin", "/terms"]) {
    const [first, second] = [await fetch(`${origin}${path}`), await fetch(`${origin}${path}`)];
    const policy = first.headers.get("content-security-policy") ?? "";
    const scriptSrc = /script-src [^;]*/.exec(policy)?.[0] ?? "";
    const nonce = /'nonce-([A-Za-z0-9+/=_-]{16,})'/.exec(scriptSrc)?.[1];
    assert.ok(nonce, `${path}: ${policy}`);
    assert.match(scriptSrc, /'strict-dynamic'/, path);
    assert.doesNotMatch(scriptSrc, /unsafe-inline|unsafe-eval/, path);
    for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"])
      assert.ok(policy.includes(directive), `${path}: ${directive}`);
    assert.equal(first.headers.get("content-security-policy-report-only"), null, path);
    assert.notEqual(/'nonce-([^']+)'/.exec(second.headers.get("content-security-policy") ?? "")?.[1], nonce, `${path}: nonce reused`);
    const tags = [...(await first.text()).matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
    assert.ok(tags.length > 0, path);
    for (const tag of tags) assert.ok(tag.includes(`nonce="${nonce}"`), `${path}: ${tag.slice(0, 120)}`);
    await second.text();
  }
});

test("security headers and private API cache policy are present", async () => {
  const response = await fetch(origin);
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  // Another site that opens this one in a new window gets no handle on it.
  assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  const status = await fetch(`${origin}/api/appointments/status`);
  assert.match(status.headers.get("cache-control"), /no-store/);
  assert.equal((await status.json()).enabled, false);
  assert.doesNotMatch(await html("/book"), /<form/);
});
