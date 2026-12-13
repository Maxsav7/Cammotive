// A customer books a detail: service, add-ons, an open time, details, then pays the
// $50 deposit on (fake) Stripe Checkout, which confirms it with a calendar invite
// and puts it on Cam's Google Calendar. They can sign in to My appointments with an
// emailed code and cancel (deposit kept); Cam can cancel (deposit refunded).
// Also: abandoned payments release the slot, busy calendar time blocks slots,
// and quote requests.
import { test, expect } from "@playwright/test";

const fakes = "http://127.0.0.1:4186";

// Turnstile's widget, replaced by one that passes immediately for the action asked.
// Each test is also a new visitor as far as the per-address rate limits go.
// Any content security policy violation (booking, Turnstile, checkout, dashboard) fails the test.
let violations = [];
test.afterEach(() => expect(violations).toEqual([]));
test.beforeEach(async ({ page, request }) => {
  violations = [];
  page.on("console", message => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()); });
  await request.post(`${fakes}/__forget-limits`);
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", route => route.fulfill({
    contentType: "text/javascript",
    body: `window.turnstile = { render(el, o) { el.textContent = "Security check passed"; setTimeout(() => o.callback("test-" + o.action), 50); return "w"; }, remove() {} };`,
  }));
});

// Emails sent so far to `to` with a matching subject (and text, if given); waits until
// there are more than `after`. Both device runs share one inbox, so checks for Cam's
// emails say which booking or request they're about.
async function emailsTo(request, to, subject, { after = 0, text } = {}) {
  let found = [];
  await expect.poll(async () => {
    const all = await (await request.get(`${fakes}/__emails`)).json();
    found = all.filter(e => e.to.includes(to) && subject.test(e.subject) && (!text || e.text.includes(text)));
    return found.length;
  }, { timeout: 15000 }).toBeGreaterThan(after);
  return found;
}
const countEmails = async (request, to, subject) =>
  (await (await request.get(`${fakes}/__emails`)).json()).filter(e => e.to.includes(to) && subject.test(e.subject)).length;
const calendarEvent = async (request, code) =>
  (await (await request.get(`${fakes}/__calendar`)).json()).find(e => e.id === `camotive${code.slice(4).toLowerCase()}`);
const chicagoDay = offset => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + offset * 86400000));

test("busy time on Cam's calendar can't be booked", async ({ page, request }) => {
  const busy = chicagoDay(2);
  const result = await (await request.get(`/api/availability?from=${busy}&days=1`)).json();
  expect(result.days[0].slots.map(s => s.state)).toEqual(["taken", "taken", "taken"]);
  await page.goto("/book");
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  await page.getByRole("button", { name: "Skip: choose a time" }).click();
  const label = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${busy}T12:00:00Z`));
  const day = page.locator(`.calendar-days button[aria-label^="${label}:"]`);
  if (await day.count()) await expect(day).toHaveAttribute("data-state", "full");
});

// Walks the five booking steps up to an enabled "Pay $50 deposit" button.
async function fillBooking(page, email, { service = "premium", addOn = true } = {}) {
  await page.goto(`/book?service=${service}&size=medium`);
  await expect(page.getByRole("radio", { name: /Premium Detail|Full Detail/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  // Premium already includes engine bay cleaning, so it isn't offered as an add-on.
  if (service === "premium") await expect(page.getByLabel(/Engine bay cleaning/)).toHaveCount(0);
  if (addOn) await page.getByLabel(/Headlight restoration/).check();
  await page.getByRole("button", { name: /choose a time/ }).click();
  const day = page.locator('.calendar-days button[data-state="open"]:not(:disabled)').first();
  const dayName = (await day.getAttribute("aria-label"))?.split(":")[0];
  await day.click();
  const slot = page.locator(".slot-list button:not(:disabled)").first();
  const when = (await slot.locator("strong").textContent()) ?? "";
  await slot.click();
  await page.getByRole("button", { name: "Next: your details" }).click();
  await page.getByLabel("Full name").fill("Test Customer");
  // A different number per booking: the same phone can only book a few times a day.
  await page.getByLabel("Mobile number").fill(`(210) 393-${String(Math.floor(Math.random() * 9000) + 1000)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Vehicle").fill("2022 Porsche 911");
  await page.getByLabel("Service address").fill("123 Main Street, San Antonio, TX");
  await page.getByRole("button", { name: "Next: review and pay" }).click();
  await expect(page.locator(".deposit-summary")).toContainText("$50");
  const pay = page.getByRole("button", { name: "Pay $50 deposit" });
  await expect(pay).toBeDisabled(); // the non-refundable deposit must be acknowledged first
  await expect(page.locator('.agree a[href="/terms"]')).toBeVisible();
  await page.getByLabel(/non-refundable if I cancel/).check();
  await expect(pay).toBeEnabled();
  return { dayName, when, pay };
}
// ...then pays, stopping on the fake Stripe Checkout page.
async function bookUntilCheckout(page, email, options) {
  const { dayName, when, pay } = await fillBooking(page, email, options);
  await pay.click();
  await expect(page.getByRole("heading", { name: "Fake Stripe Checkout" })).toBeVisible();
  return { dayName, when };
}

test("the details step points out a mistyped phone number or email before going on", async ({ page }) => {
  await page.goto("/book?service=full&size=small");
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  await page.getByRole("button", { name: /choose a time/ }).click();
  await page.locator('.calendar-days button[data-state="open"]:not(:disabled)').first().click();
  await page.locator(".slot-list button:not(:disabled)").first().click();
  await page.getByRole("button", { name: "Next: your details" }).click();
  const phone = page.getByLabel("Mobile number"), email = page.getByLabel("Email");
  await page.getByLabel("Full name").fill("Jim Test");
  await phone.fill("(210) 555-0123");
  await email.fill("jim@gmial.com");
  await page.getByLabel("Vehicle").fill("2022 Porsche 911");
  await page.getByLabel("Service address").fill("123 Main Street, San Antonio, TX");
  await page.getByRole("button", { name: "Next: review and pay" }).click();
  // Still on the details step, with the problem next to the field.
  await expect(page.getByRole("heading", { name: "Where is the car?" })).toBeVisible();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await expect(phone).toBeFocused();
  await expect(page.locator("#booking-phone-note")).toHaveText("Invalid phone number.");
  // A likely typo gets a one-tap fix, but doesn't block.
  await page.getByRole("button", { name: "jim@gmail.com" }).click();
  await expect(email).toHaveValue("jim@gmail.com");
  await phone.fill("2103931934");
  await phone.blur();
  await expect(phone).toHaveValue("(210) 393-1934");
  await expect(phone).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Next: review and pay" }).click();
  await expect(page.getByRole("button", { name: "Pay $50 deposit" })).toBeVisible();
});

test("if the email's domain takes no email, the customer is sent back to fix it", async ({ page }) => {
  const { pay } = await fillBooking(page, "someone@nomail.example");
  await pay.click();
  const email = page.getByLabel("Email");
  await expect(page.getByRole("heading", { name: "Where is the car?" })).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#booking-email-note")).toHaveText("Invalid email address.");
  await email.fill("someone@example.com");
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Next: review and pay" }).click();
  await page.getByLabel(/non-refundable if I cancel/).check();
  await page.getByRole("button", { name: "Pay $50 deposit" }).click();
  await expect(page.getByRole("heading", { name: "Fake Stripe Checkout" })).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click(); // leave without paying
});

test("if a booking is refused, the customer sees why and can try again", async ({ page }, testInfo) => {
  // The first try is refused (too many requests), the second finds the slot just taken.
  const refusals = [
    { status: 429, error: "Too many requests. Please try later or call Camotive." },
    { status: 409, error: "That time was just taken. Please choose another slot." },
  ];
  await page.route("**/api/appointments", route => {
    const refusal = route.request().method() === "POST" && refusals.shift();
    return refusal ? route.fulfill({ status: refusal.status, contentType: "application/json", body: JSON.stringify({ error: refusal.error }) }) : route.fallback();
  });
  const { pay } = await fillBooking(page, `retry-${testInfo.project.name}@example.com`);
  await pay.click();
  await expect(page.locator(".form-error")).toContainText("Too many requests");
  await expect(pay).toBeEnabled(); // a fresh security check, and the button works again
  await pay.click();
  await expect(page.locator(".form-error")).toContainText("just taken");
  await page.locator(".slot-list button:not(:disabled)").first().click();
  await page.getByRole("button", { name: "Next: your details" }).click();
  await page.getByRole("button", { name: "Next: review and pay" }).click();
  await expect(pay).toBeEnabled();
  await pay.click();
  await expect(page.getByRole("heading", { name: "Fake Stripe Checkout" })).toBeVisible();
  // Leave without paying, so the slot isn't held for the tests after this one.
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.locator(".booking-notice")).toContainText("nothing was booked or charged");
});
const slotState = async (page, dayName, when) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  await page.getByRole("button", { name: "Skip: choose a time" }).click();
  await expect(page.locator(".availability-calendar")).toHaveAttribute("aria-busy", "false"); // days are disabled while loading
  const sameDay = page.locator(`.calendar-days button[aria-label^="${dayName}:"]`);
  await expect(sameDay).toBeVisible();
  if (!await sameDay.isEnabled()) return "taken";
  await sameDay.click();
  return await page.locator(".slot-list button", { hasText: when }).isDisabled() ? "taken" : "open";
};

test("book with a deposit, view in My appointments, cancel and keep the deposit", async ({ page, request }, testInfo) => {
  const email = `${testInfo.project.name}@example.com`;
  const { dayName, when } = await bookUntilCheckout(page, email);
  await page.getByRole("button", { name: "Pay $50.00" }).click();
  await expect(page.getByRole("heading", { name: "You're booked." })).toBeVisible();
  await expect(page.locator(".booking-done")).toContainText("$50 deposit is paid");
  const code = (await page.locator(".done-summary dd").first().textContent())?.trim();
  expect(code).toMatch(/^CAM-[A-F0-9]{12}$/);
  await expect(page.locator(".done-summary")).toContainText("Headlight restoration");
  await expect(page.locator(".done-summary")).toContainText("$25 off your first visit", { useInnerText: true }); // a first booking for this email and phone

  // Confirmation with an invite and a link to My appointments; Cam notified; calendar event.
  const [booked] = await emailsTo(request, email, /^Booked:/);
  expect(booked.text).toContain(when);
  expect(booked.text).toContain("$50 deposit is paid");
  expect(Buffer.from(booked.attachments[0].content, "base64").toString()).toContain("STATUS:CONFIRMED");
  const access = /(\/appointment#access=[a-f0-9]{64})/.exec(booked.text)?.[1];
  expect(access).toBeTruthy();
  const [camEmail] = await emailsTo(request, "cam@example.com", /^New booking:/, { text: code });
  expect(camEmail.text).toContain("deposit is paid");
  await expect.poll(async () => Boolean(await calendarEvent(request, code)), { timeout: 15000 }).toBe(true);
  expect(await slotState(page, dayName, when)).toBe("taken");

  // The email link signs straight in to My appointments.
  await page.goto(access);
  await expect(page).toHaveURL(/\/appointment$/);
  await expect(page.getByRole("heading", { name: "Your appointments" })).toBeVisible();
  await expect(page.locator(".appointment-card", { hasText: code })).toContainText("$50 deposit paid");
  // Signing out ends the session on the server too.
  const session = await page.evaluate(() => sessionStorage.getItem("camotive-session"));
  const signedOut = page.waitForResponse(r => r.url().endsWith("/api/account/session") && r.request().method() === "DELETE");
  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await signedOut).status()).toBe(200);
  expect((await request.get("/api/account/appointments", { headers: { authorization: `Bearer ${session}` } })).status()).toBe(401);

  // Or sign in with an emailed 6-digit code.
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("6-digit code").fill("000000");
  const [signin] = await emailsTo(request, email, /sign-in code/);
  const otp = /^(\d{6}) is your/.exec(signin.subject)[1];
  if (otp !== "000000") {
    await page.getByRole("button", { name: "View my appointments" }).click();
    await expect(page.locator(".manage-message")).toContainText("isn't right");
  }
  await page.getByLabel("6-digit code").fill(otp);
  await page.getByRole("button", { name: "View my appointments" }).click();
  const card = page.locator(".appointment-card", { hasText: code });
  await expect(card).toContainText("Confirmed");
  await expect(card).toContainText("2022 Porsche 911");

  // Cancel: confirm step warns the deposit is kept.
  await card.getByRole("button", { name: "Cancel appointment" }).click();
  await expect(card.locator(".manage-confirm")).toContainText("non-refundable");
  await card.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.locator(".manage-message")).toContainText("Cancelled");
  await expect(page.locator(".appointment-card", { hasText: code })).toContainText("deposit kept");

  const [cancelled] = await emailsTo(request, email, /^Cancelled:/);
  expect(cancelled.text).toContain("non-refundable");
  await emailsTo(request, "cam@example.com", /^Customer cancelled:/, { text: code });
  await expect.poll(async () => Boolean(await calendarEvent(request, code)), { timeout: 15000 }).toBe(false);
  const refunds = await (await request.get(`${fakes}/__refunds`)).json();
  expect(refunds.some(r => r["metadata[booking_code]"] === code)).toBe(false);
  expect(await slotState(page, dayName, when)).toBe("open");
});

test("Cam cancels a paid booking and the deposit is refunded", async ({ page, request }, testInfo) => {
  const email = `refund-${testInfo.project.name}@example.com`;
  await bookUntilCheckout(page, email, { service: "full", addOn: false });
  await page.getByRole("button", { name: "Pay $50.00" }).click();
  await expect(page.getByRole("heading", { name: "You're booked." })).toBeVisible();
  const code = (await page.locator(".done-summary dd").first().textContent())?.trim();
  const [camEmail] = await emailsTo(request, "cam@example.com", /^New booking:/, { text: code });
  const link = /http:\/\/127\.0\.0\.1:\d+(\/manage#booking=[^\s]+)/.exec(camEmail.text)?.[1];
  await page.goto(link);
  await expect(page.locator(".status-pill")).toHaveText("Confirmed");
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.locator(".status-pill")).toHaveText("Cancelled");
  const refunds = await (await request.get(`${fakes}/__refunds`)).json();
  expect(refunds.some(r => r["metadata[booking_code]"] === code && /^pi_test_/.test(r.payment_intent))).toBe(true);
  const [cancelled] = await emailsTo(request, email, /^Cancelled:/);
  expect(cancelled.text).toContain("refunded");
});

test("going back from checkout without paying releases the time", async ({ page }, testInfo) => {
  const { dayName, when } = await bookUntilCheckout(page, `back-${testInfo.project.name}@example.com`, { addOn: false });
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.locator(".booking-notice")).toContainText("nothing was booked or charged");
  await expect(page.getByRole("heading", { name: "Review and pay the deposit" })).toBeVisible(); // details kept
  await expect(page.locator(".review-list")).toContainText("2022 Porsche 911");
  await expect.poll(() => slotState(page, dayName, when), { timeout: 10000 }).toBe("open");
});

test("if Stripe's webhook is late, the return page confirms with Stripe directly", async ({ page, request }, testInfo) => {
  const email = `late-${testInfo.project.name}@example.com`;
  await bookUntilCheckout(page, email, { addOn: false });
  // Submit the fake checkout with the webhook suppressed.
  await page.evaluate(() => { const form = document.querySelector("form"); form.action = `${location.pathname}?webhook=late`; form.submit(); });
  await expect(page.getByRole("heading", { name: "You're booked." })).toBeVisible({ timeout: 20000 });
  await emailsTo(request, email, /^Booked:/);
});

test("if the security check fails once and then passes, the warning goes away and the form works", async ({ page, request }, testInfo) => {
  const email = `retry-${testInfo.project.name}@example.com`;
  // Turnstile reports an error (as with Safari's privacy settings), then passes on its own retry.
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", route => route.fulfill({
    contentType: "text/javascript",
    body: `window.turnstile = { render(el, o) { el.textContent = "Security check"; setTimeout(() => o["error-callback"](), 50);
      setTimeout(() => { el.textContent = "Security check passed"; o.callback("test-" + o.action); }, 1200); return "w"; }, remove() {} };`,
  }));
  await page.goto("/quote?service=ceramic");
  const warning = page.getByRole("alert").filter({ hasText: /security check/i });
  await expect(warning).toHaveText("The security check didn't go through. Tap the box above to try again, or call (210) 573-0671.");
  await expect(warning).toBeHidden();
  await page.getByLabel("Vehicle").fill(`2022 Honda Civic (${testInfo.project.name})`);
  await page.getByLabel("Full name").fill("Retry Customer");
  await page.getByLabel("Mobile number").fill("(210) 393-0198");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Request a quote" }).click();
  await expect(page.getByRole("heading", { name: /reply within one business day/ })).toBeVisible();
  await emailsTo(request, email, /quote/i);
});

test("request a ceramic coating quote", async ({ page, request }, testInfo) => {
  const email = `quote-${testInfo.project.name}@example.com`;
  await page.goto("/quote?service=ceramic");
  await expect(page.getByRole("radio", { name: "Ceramic coating" })).toBeChecked();
  await page.getByLabel("Vehicle").fill(`2023 Tesla Model Y, white (${testInfo.project.name})`);
  await page.getByLabel("Full name").fill("Quote Customer");
  // The same phone and email checks as booking.
  await page.getByLabel("Mobile number").fill("800 234 5678");
  await page.getByLabel("Email").fill(email.replace("example.com", "example.con"));
  const send = page.getByRole("button", { name: "Request a quote" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.locator("#quote-phone-note")).toHaveText("Invalid phone number.");
  await page.getByRole("button", { name: email }).click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByLabel("Mobile number").fill("(210) 393-0199");
  await send.click();
  await expect(page.getByRole("heading", { name: /reply within one business day/ })).toBeVisible();
  await emailsTo(request, email, /quote/i);
  await emailsTo(request, "cam@example.com", /quote/i, { text: `2023 Tesla Model Y, white (${testInfo.project.name})` });
});

test("the homepage shows the next open time and links to it", async ({ page }) => {
  await page.goto("/");
  const next = page.locator("a.next-opening");
  await expect(next).toBeVisible();
  await next.click();
  await expect(page).toHaveURL(/\/book\?date=\d{4}-\d{2}-\d{2}&time=/);
  await page.getByRole("button", { name: "Next: add-ons" }).click();
  await page.getByRole("button", { name: "Skip: choose a time" }).click();
  await expect(page.locator(".slot-list button.selected")).toHaveCount(1);
});

test("Cam's dashboard: sign in with an emailed code, move a job, block a day, reply to quotes", async ({ page, request }, testInfo) => {
  const email = `dash-${testInfo.project.name}@example.com`;
  await bookUntilCheckout(page, email, { service: "full", addOn: false });
  await page.getByRole("button", { name: "Pay $50.00" }).click();
  await expect(page.getByRole("heading", { name: "You're booked." })).toBeVisible();
  const code = (await page.locator(".done-summary dd").first().textContent())?.trim();
  await page.goto("/quote?service=correction");
  await page.getByLabel("Vehicle").fill(`2019 Audi S5 ${testInfo.project.name}`);
  await page.getByLabel("Full name").fill("Quote Person");
  await page.getByLabel("Mobile number").fill("(210) 393-0177");
  await page.getByLabel("Email").fill(`q-${email}`);
  await page.getByRole("button", { name: "Request a quote" }).click();
  await expect(page.getByRole("heading", { name: /reply within one business day/ })).toBeVisible();

  // First time: set a password with an emailed code.
  const password = `detail-${testInfo.project.name}-passphrase`;
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard sign-in" })).toBeVisible();
  await page.getByRole("button", { name: /Forgot your password/ }).click();
  await page.getByLabel("Email").fill("cam@example.com");
  // The other device's run already emailed Cam a code: wait for this one's.
  const earlierCodes = await countEmails(request, "cam@example.com", /dashboard code/);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  const [codeEmail] = (await emailsTo(request, "cam@example.com", /dashboard code/, { after: earlierCodes })).slice(-1);
  await page.getByLabel("6-digit code").fill(codeEmail.subject.slice(0, 6));
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Save password and sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  // The session is a cookie the page's scripts can't read, and isn't kept anywhere they can.
  const sessionCookie = (await page.context().cookies()).find(c => c.name === "camotive-admin");
  expect(sessionCookie?.value).toMatch(/^[a-f0-9]{64}$/);
  expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("camotive-admin");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/[a-f0-9]{64}/);
  // Sign out ends the session; signing back in uses the password, and the email is remembered.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dashboard sign-in" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("cam@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".admin-toast")).toContainText("don't match");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  const job = page.locator(".admin-job", { hasText: code });
  await expect(job).toContainText("$50 paid");
  await expect(job.getByRole("link", { name: "Directions" })).toHaveAttribute("href", /google\.com\/maps/);
  // Move it to the same day's evening window.
  await job.getByRole("button", { name: "Move" }).click();
  await job.locator(".admin-windows label", { hasText: "4–8 PM" }).click();
  await job.getByRole("button", { name: "Move and email customer" }).click();
  await expect(page.locator(".admin-toast")).toContainText("Moved");
  await expect(page.locator(".admin-job", { hasText: code })).toContainText("4–8 PM");
  await expect(page.locator(".admin-job", { hasText: code }).locator(".badge")).toHaveText("Moved");
  await emailsTo(request, email, /^Moved:/);

  // Stays signed in after a reload.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  // Block a whole day; the booking page shows it as full.
  // Phones show one section at a time (tabs); wider screens show them side by side.
  const openTab = async name => { const tab = page.getByRole("tab", { name }); if (await tab.isVisible()) await tab.click(); };
  await openTab("Time off");
  const blockDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + (testInfo.project.name === "phone" ? 41 : 40) * 86400000));
  await page.getByLabel("Date").fill(blockDay);
  await page.getByRole("button", { name: "Block", exact: true }).click();
  // The other device's run may already have a whole day listed, so wait for the
  // confirmation that this block was saved.
  await expect(page.locator(".admin-toast")).toContainText("Blocked");
  await expect(page.locator(".admin-blocks")).toContainText("Whole day");
  const blocked = await (await request.get(`/api/availability?from=${blockDay}&days=1`)).json();
  expect(blocked.days[0].slots.map(s => s.state)).toEqual(["taken", "taken", "taken"]);

  // Quotes: mark the new request replied.
  await openTab(/Quotes/);
  const quote = page.locator(".admin-quote", { hasText: `2019 Audi S5 ${testInfo.project.name}` });
  await expect(quote).toContainText("Paint correction");
  await quote.getByRole("button", { name: "Mark replied" }).click();
  await expect(page.locator(".admin-quote", { hasText: `2019 Audi S5 ${testInfo.project.name}` })).toHaveCount(0); // "Needs a reply" filter

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dashboard sign-in" })).toBeVisible();
});
