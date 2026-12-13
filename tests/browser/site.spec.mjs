// Real-browser checks on desktop and phone: every page loads without errors,
// nothing overflows sideways, key interactions work, and there are no serious
// accessibility problems. Booking runs unconfigured, so its fallback must show.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const pages = ["/", "/mobile-detailing", "/ceramic-coating", "/paint-correction", "/locations", "/stone-oak",
  "/alamo-heights", "/the-dominion", "/leon-springs", "/downtown", "/our-work", "/reviews", "/contact", "/about", "/book", "/appointment", "/quote", "/manage", "/admin", "/terms"];

// Collects browser errors and broken same-origin requests for the current page.
function watch(page) {
  const problems = [];
  page.on("pageerror", error => problems.push(`script error: ${error.message}`));
  page.on("console", message => {
    // Includes content security policy violations: the policy is enforced, so any is a bug.
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("response", response => {
    if (response.url().startsWith("http://127.0.0.1") && response.status() >= 400 && !response.url().includes("not-a-camotive-page"))
      problems.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  return problems;
}

for (const path of pages) {
  test(`${path} loads cleanly and fits the screen`, async ({ page }) => {
    const problems = watch(page);
    const response = await page.goto(path, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.title()).toContain("Camotive");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });

  test(`${path} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = results.violations.filter(v => v.impact === "serious" || v.impact === "critical")
      .map(v => `${v.id} (${v.nodes.length}): ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
    expect(serious).toEqual([]);
  });
}

// Tablet widths sit between the phone and desktop projects, so check the header there directly.
test("the header fits at every tablet width", async ({ page }) => {
  await page.goto("/");
  for (const width of [768, 801, 820, 834, 900, 1024, 1100]) {
    await page.setViewportSize({ width, height: 1000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `page scrolls sideways at ${width}px`).toBeLessThanOrEqual(1);
  }
});

test("before payment is set up, every booking step works and the last one sends the booking by text", async ({ page }) => {
  const posts = [];
  page.on("request", r => { if (r.method() === "POST" && r.url().includes("/api/")) posts.push(r.url()); });
  await page.goto("/book?service=full&size=small");
  await expect(page.locator("h1")).toContainText("Book your detail.");
  await expect(page.locator(".inner-hero")).toContainText("pay a $50 deposit");
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  await page.getByLabel(/Engine bay cleaning/).check();
  await page.getByRole("button", { name: "Next: choose a time" }).click();
  await expect(page.locator('.availability-calendar[aria-busy="false"]')).toBeVisible();
  await page.locator('.calendar-days button[data-state="open"]:not(:disabled)').first().click();
  await page.locator(".slot-list button:not(:disabled)").first().click();
  await page.getByRole("button", { name: "Next: your details" }).click();
  await page.getByLabel("Full name").fill("Test Customer");
  await page.getByLabel("Mobile number").fill("(210) 393-0123");
  await page.getByLabel("Email").fill("test@example.com");
  await page.getByLabel("Vehicle").fill("2022 Porsche 911");
  await page.getByLabel("Service address").fill("123 Main Street, San Antonio, TX");
  await page.getByRole("button", { name: "Next: review" }).click();
  await expect(page.locator(".text-mode-note")).toContainText("Online payment isn't available yet");
  // The booking can't be sent until the Terms of Service are accepted.
  await expect(page.getByRole("button", { name: "Text us this booking" })).toBeDisabled();
  await expect(page.locator('.booking-panel .agree a[href="/terms"]')).toBeVisible();
  await page.getByLabel(/I agree to the Terms of Service/).check();
  const text = page.getByRole("link", { name: "Text us this booking" });
  const body = decodeURIComponent((await text.getAttribute("href")).split("body=")[1]);
  for (const part of ["Full Detail, small + Engine bay cleaning", "2022 Porsche 911", "123 Main Street", "test@example.com", "Estimate: $275", "I agree to the Camotive Terms of Service"]) expect(body).toContain(part);
  await expect(page.locator('.booking-panel a[href^="tel:"]')).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay \$50/ })).toHaveCount(0);
  expect(posts, "nothing is submitted while booking is off").toEqual([]);
});

test("schedule buttons lead to the booking page", async ({ page }) => {
  await page.goto("/");
  await page.locator('a[href="/book"]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/book$/);
});

test("navigation works at this screen size", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    const toggle = page.getByRole("button", { name: "Open navigation" });
    await toggle.click();
    await expect(page.locator("#mobile-nav")).toBeVisible();
    await expect(page.getByRole("button", { name: "Close navigation" })).toBeVisible();
  } else {
    await expect(page.locator(".header-phone")).toBeVisible();
  }
});

test("theme toggle switches between dark and light", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Switch to (light|dark) mode/ });
  const before = await toggle.getAttribute("aria-label");
  await toggle.click();
  await expect(toggle).not.toHaveAttribute("aria-label", before ?? "");
});

test("unknown pages return 404", async ({ page }) => {
  const response = await page.goto("/not-a-camotive-page");
  expect(response?.status()).toBe(404);
});

test("phone menu traps focus, closes on Escape, and returns focus to the menu button", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone-only menu");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open navigation" });
  await toggle.click();
  const panel = page.getByRole("dialog", { name: "Site menu" });
  await expect(panel).toBeVisible();
  await expect(page.locator(":focus")).toHaveAttribute("href", "/"); // first link in the panel
  for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
  expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "Open navigation" })).toBeFocused();
});

test("Instagram and TikTok are a tap away in the phone menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone-only menu");
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const panel = page.getByRole("dialog", { name: "Site menu" });
  for (const name of [/^Instagram/, /^TikTok/]) {
    const link = panel.getByRole("link", { name });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("target", "_blank");
  }
});

test("phone menu groups expand and links navigate", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone-only menu");
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Services" }).click();
  await page.getByRole("dialog", { name: "Site menu" }).getByRole("link", { name: "Ceramic Coating" }).click();
  await expect(page).toHaveURL(/\/ceramic-coating$/);
});

test("ceramic coating page shows the client coating showcase", async ({ page }) => {
  await page.goto("/ceramic-coating");
  const showcase = page.locator(".coating-showcase");
  await expect(showcase.getByRole("heading", { name: "Depth you can see in daylight." })).toBeVisible();
  await expect(showcase.locator(".showcase-card img")).toHaveCount(4);
  await expect(showcase.locator("video")).toHaveCount(2);
  const feature = showcase.locator(".showcase-video");
  await feature.scrollIntoViewIfNeeded();
  expect(await feature.evaluate(v => v.muted)).toBe(true);
});

test("our work photos slide past in a carousel you can step through, pause and filter", async ({ page }) => {
  await page.goto("/our-work");
  const carousel = page.locator('[aria-roledescription="carousel"]');
  const count = carousel.locator(".work-count");
  await expect(carousel.locator('[aria-roledescription="slide"]')).toHaveCount(34);
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
  await carousel.getByRole("button", { name: "Next photos" }).click();
  await expect(count).toHaveText(/^2(–\d+)? of 34$/);
  // It goes round: back from the first photos shows the last ones.
  await carousel.getByRole("button", { name: "Previous photos" }).click();
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
  await carousel.getByRole("button", { name: "Previous photos" }).click();
  await expect(count).toHaveText(/(^|–)34 of 34$/);
  const pause = carousel.getByRole("button", { name: "Pause slideshow" });
  await pause.click();
  await expect(carousel.getByRole("button", { name: "Play slideshow" })).toBeVisible();
  await page.getByRole("button", { name: "Coating" }).click();
  await expect(carousel.locator('[aria-roledescription="slide"]')).toHaveCount(4);
  await expect(count).toHaveText(/^1(–\d+)? of 4$/);
  // Every slide links to its full-size photo.
  await expect(carousel.locator('[aria-roledescription="slide"] a[target="_blank"]')).toHaveCount(4);
});

test("the videos line up with the photos above them, with no empty band beside them", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones swipe through the videos");
  await page.goto("/our-work");
  const photos = await page.locator(".work-track").boundingBox();
  const videos = await page.locator(".work-videos").boundingBox();
  expect(Math.abs(videos.x - photos.x)).toBeLessThan(2);
  expect(Math.abs(videos.width - photos.width)).toBeLessThan(2);
  const last = await page.locator(".work-videos figure").last().boundingBox();
  expect(Math.abs(last.x + last.width - (photos.x + photos.width))).toBeLessThan(2);
});

test("the carousel moves on by itself, except for people who prefer less motion", async ({ page }) => {
  await page.clock.install();
  await page.goto("/our-work");
  const carousel = page.locator('[aria-roledescription="carousel"]');
  const count = carousel.locator(".work-count");
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
  // Only while it's on screen. While it runs, its position isn't announced to screen readers.
  await page.clock.runFor(6000);
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
  await carousel.scrollIntoViewIfNeeded();
  await expect(count).toHaveAttribute("aria-live", "off");
  await page.clock.runFor(6000);
  await expect(count).toHaveText(/^2(–\d+)? of 34$/);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await carousel.scrollIntoViewIfNeeded();
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
  await expect(page.getByRole("button", { name: "Play slideshow" })).toBeVisible();
  await expect(count).toHaveAttribute("aria-live", "polite");
  await page.clock.runFor(12000);
  await expect(count).toHaveText(/^1(–\d+)? of 34$/);
});

test("About Us introduces the owner with his photo, and the homepage doesn't", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("section.owner")).toHaveCount(0);
  await expect(page.locator('footer a[href="/about"]')).toHaveText("About Us");
  await page.goto("/about");
  const owner = page.locator("section.owner");
  await expect(owner.getByRole("heading", { name: "Driven by detail." })).toBeVisible();
  await expect(owner).toContainText("Camron Freeman");
  const photo = owner.getByRole("img", { name: /Camron Freeman/ });
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  // The photo scrolls with the page: it keeps its place in the section rather than following the reader.
  const offset = () => photo.evaluate(img => img.getBoundingClientRect().top - img.closest("section").getBoundingClientRect().top);
  const before = await offset();
  await page.mouse.wheel(0, 600); await page.waitForTimeout(300);
  expect(Math.abs(await offset() - before)).toBeLessThan(1);
});

// Side by side, the photo's top lines up with the first paragraph of Camron's story, under the
// heading, rather than with the small "Meet the owner" label above it. On phones it comes first.
test("the owner photo lines up with the start of the story", async ({ page }, testInfo) => {
  const measure = () => page.evaluate(() => {
    const top = selector => document.querySelector(selector).getBoundingClientRect().top;
    return { label: top(".owner .eyebrow"), heading: top("#owner-heading"), story: top(".owner-copy > p"), photo: top(".owner-photo") };
  });
  await page.goto("/about");
  if (testInfo.project.name === "phone") {
    const { photo, label } = await measure();
    expect(photo).toBeLessThan(label);
    return;
  }
  for (const width of [820, 1100, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const { label, heading, story, photo } = await measure();
    expect(photo, `${width}px: below the heading`).toBeGreaterThan(heading);
    expect(Math.abs(photo - story), `${width}px: level with the first paragraph`).toBeLessThan(2);
    expect(photo - label, `${width}px: only a little lower than before`).toBeLessThan(160);
  }
});

test("Terms of Service: linked from every footer, with the deposit and cancellation terms", async ({ page }) => {
  await page.goto("/");
  await page.locator(".footer-bottom").getByRole("link", { name: "Terms of Service" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.locator("h1")).toHaveText("Terms of Service.");
  await expect(page.locator(".terms-summary")).toContainText("If you cancel, the deposit is non-refundable.");
  await expect(page.locator("#cancelling")).toContainText("$50 deposit is non-refundable");
  await expect(page.locator("#booking")).toContainText("$25 off one Full or Premium Detail");
  await expect(page.locator(".terms-section")).toHaveCount(16);
  // The effective date names the version a booking agreed to, so it shows on every screen size.
  await expect(page.locator(".terms-effective")).toBeVisible();
  await expect(page.locator(".terms-effective")).toHaveText(/^Effective \w+ \d{1,2}, \d{4}$/);
});

// "Which detail do I need?" on /mobile-detailing: every answer fits on one line, each row of
// answers spans the column, and on wide screens the recommendation card's top and bottom line
// up with the first question and the last row of answers, before and after answering.
test("the detail chooser lines up at every width", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets its own widths");
  const measure = () => page.evaluate(() => {
    const box = el => el.getBoundingClientRect();
    const column = box(document.querySelector(".chooser-questions")), card = box(document.querySelector(".chooser-result"));
    const rows = [...document.querySelectorAll(".chooser-questions fieldset > div")].map(row => {
      const labels = [...row.querySelectorAll("label")].map(box);
      return { left: Math.min(...labels.map(b => b.left)), right: Math.max(...labels.map(b => b.right)), bottom: Math.max(...labels.map(b => b.bottom)), tallest: Math.max(...labels.map(b => b.height)) };
    });
    return { column: { left: column.left, right: column.right, top: column.top }, card: { left: card.left, top: card.top, bottom: card.bottom }, rows };
  });
  const check = (layout, label) => {
    for (const [i, row] of layout.rows.entries()) {
      expect(row.tallest, `${label}, question ${i + 1}: an answer wraps`).toBeLessThanOrEqual(54);
      expect(Math.abs(row.left - layout.column.left), `${label}, question ${i + 1}: left edge`).toBeLessThanOrEqual(1);
      expect(Math.abs(row.right - layout.column.right), `${label}, question ${i + 1}: right edge`).toBeLessThanOrEqual(1);
    }
    if (layout.card.left > layout.column.right) {
      expect(Math.abs(layout.card.top - layout.column.top), `${label}: card top`).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.card.bottom - layout.rows.at(-1).bottom), `${label}: card bottom`).toBeLessThanOrEqual(1);
    } else {
      expect(Math.abs(layout.card.left - layout.column.left), `${label}: card under the questions`).toBeLessThanOrEqual(1);
    }
  };
  for (const width of [1440, 1288, 1180, 1141, 1140, 1024, 820, 600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/mobile-detailing");
    check(await measure(), `${width}px`);
    // The longest recommendation.
    for (const answer of ["A few months ago", "Stains, spills or pet hair", "Not right now"]) await page.getByText(answer, { exact: true }).click();
    await expect(page.locator(".chooser-result h3")).toHaveText("Premium Detail");
    check(await measure(), `${width}px, recommending`);
  }
});
