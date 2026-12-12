// $25 off a customer's first online booking of a Full or Premium Detail, applied
// automatically (no code). Maintenance Details aren't discounted.
//
// A booking is a first visit when neither its email nor its phone number has
//   - had a paid online booking (first_visit_claims, recorded for every paid
//     booking, discounted or not; before December 2026 only for discounted ones),
//   - a paid online booking that wasn't refunded (by exact email, for bookings
//     paid before every booking was recorded),
//   - another online booking being paid for right now (stops two at once), or
//   - a booking from the original booking form (the legacy appointments table).
// Emails are compared as the inbox they reach (sameInbox), so "+tags" and Gmail's
// ignored dots don't make a new customer. Phone numbers are already stored as
// +1 and ten digits.
// If Camotive cancels and refunds a booking, its record is removed: the customer
// never got that visit, so they still get the discount when they rebook. Only keyed
// hashes are stored. Eligibility is only ever decided while creating a booking and
// never exposed on its own, so the site can't be used to look up who is a customer.
import { db } from "./booking-store";
import { digest, unseal } from "./booking-security";
import { firstVisitDiscount, firstVisitPackages } from "./booking-catalog";
import type { BookingDetails } from "./booking-emails";
import { ACTIVE, activeParams } from "./booking-payments";

// The inbox an address reaches: lower case, without a "+tag" (most providers,
// Gmail, Outlook and iCloud included, deliver name+anything@ to name@), and for
// Gmail without dots, which it ignores (googlemail.com is Gmail too).
export function sameInbox(email: string) {
  const at = email.lastIndexOf("@");
  let local = email.slice(0, at).trim().toLowerCase().split("+")[0];
  let domain = email.slice(at + 1).trim().toLowerCase();
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}
const emailKey = (email: string) => digest(`first-visit:email:${email}`);
const claimKeys = async (email: string, phone: string) => [await emailKey(sameInbox(email)), await digest(`first-visit:phone:${phone}`)];
// Legacy rows store the phone as typed; compare the last ten digits.
const tenDigits = (phone: string) => phone.replace(/\D/g, "").slice(-10);
const LEGACY_PHONE = "substr(replace(replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), '+', ''), -10)";

// `requestKey` is the booking being created, so its own hold (or, on a retried
// request, its own paid booking and claim) doesn't count against it.
export async function isFirstVisit(email: string, phone: string, requestKey: string) {
  // Records made before emails were compared by inbox used the address as typed.
  const keys = [...await claimKeys(email, phone), await emailKey(email)];
  const claimed = await db.prepare(`SELECT 1 AS used FROM first_visit_claims WHERE key_hash IN (?, ?, ?)
    AND code NOT IN (SELECT code FROM secure_bookings WHERE request_key = ?)`).bind(...keys, requestKey).first();
  if (claimed) return false;
  const booked = await db.prepare(`SELECT 1 AS used FROM secure_bookings b LEFT JOIN booking_payments pay ON pay.code = b.code
    WHERE b.email_hash = ? AND b.request_key != ? AND (${ACTIVE} OR (pay.paid_at IS NOT NULL AND pay.refunded_at IS NULL))`)
    .bind(await digest(email), requestKey, ...activeParams()).first();
  if (booked) return false;
  // Checkouts open right now (at most a few: holds last 30 minutes), compared by
  // inbox and phone, which aren't stored in the clear.
  const inbox = sameInbox(email);
  const holds = await db.prepare(`SELECT details FROM secure_bookings b WHERE b.status = 'pending' AND b.request_key != ? AND ${ACTIVE}`)
    .bind(requestKey, ...activeParams()).all();
  for (const { details } of holds.results ?? []) {
    const other = await unseal(String(details)) as BookingDetails;
    if (other.phone === phone || sameInbox(other.email) === inbox) return false;
  }
  const legacy = await db.prepare(`SELECT 1 AS used FROM appointments WHERE lower(trim(email)) = ? OR ${LEGACY_PHONE} = ?`)
    .bind(email, tenDigits(phone)).first();
  return !legacy;
}

export const discountFor = async (packageId: string, email: string, phone: string, requestKey: string) =>
  firstVisitPackages.includes(packageId) && await isFirstVisit(email, phone, requestKey) ? firstVisitDiscount : 0;

// A deposit was paid: this email and phone now belong to a customer, whether or
// not this booking had the discount. Idempotent; the first booking to claim a key keeps it.
export async function claimFirstVisit(code: string) {
  const row = await db.prepare("SELECT details FROM secure_bookings WHERE code = ?").bind(code).first();
  if (!row) return;
  const d = await unseal(String(row.details)) as BookingDetails;
  const now = Math.floor(Date.now() / 1000);
  for (const key of await claimKeys(d.email, d.phone))
    await db.prepare("INSERT OR IGNORE INTO first_visit_claims (key_hash, code, created_at) VALUES (?, ?, ?)").bind(key, code, now).run();
}

// Camotive cancelled and refunded the booking: that visit never happened, so it
// doesn't count against a first-visit discount.
export async function releaseFirstVisit(code: string) {
  await db.prepare("DELETE FROM first_visit_claims WHERE code = ?").bind(code).run();
}
