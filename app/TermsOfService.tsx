// Terms of Service for Camotive Detailing, at /terms: the same agreement as the printed
// Terms & Policies Agreement, word for word, except that the printed form's "signing below"
// and opt-out box become "a printed copy of this agreement". Customers accept these when
// booking (BookingFlow), and the version they accepted is stored with the booking.
// Figures come from the booking catalog so the terms never drift from the site.
// After changing any wording, bump TERMS_VERSION in lib/terms.ts.
import { depositDollars, firstVisitDiscount, holdMinutes, slotLabel, bookingTimes } from "../lib/booking-catalog";
import { TERMS_EFFECTIVE, RECORD_RETENTION_DAYS } from "../lib/terms";

const phone = <a href="tel:+12105730671">(210) 573-0671</a>;
const section = (id: string, n: number) => <a href={`#${id}`}>section {n}</a>;
// "8:00 AM" → Morning, "12:00 PM" → Afternoon, "4:00 PM" → Evening.
const windowName = (start: string) => {
  const hour = (parseInt(start, 10) % 12) + (start.endsWith("PM") ? 12 : 0);
  return hour < 12 ? "Morning" : hour < 16 ? "Afternoon" : "Evening";
};

const sections: [id: string, title: string, body: React.ReactNode][] = [
  ["agreement", "Who we are and this agreement", <>
    <p>This agreement is between you (the “Customer”) and Camotive Detailing (“Camotive,” “we,” or “us”), a mobile detailing business in San Antonio, Texas, owned and operated by Camron Freeman. It applies to appointments booked online, by text, or by phone. You must be at least 18 years old to book.</p>
    <p>We will make these terms available before you accept them. You accept by checking the online agreement box, signing a printed copy of this agreement, confirming agreement by text or phone, or authorizing us to begin after receiving these terms.</p>
  </>],
  ["services", "Services and prices", <>
    <p>Website prices are starting prices by vehicle size. We assess the vehicle on arrival and <strong>confirm the final price and scope with you before work begins</strong>. Additional work may increase the price. Excessive pet hair or sand removal starts at $50. Severe stains, smoke, urine, mildew, mold, and unusually neglected vehicles are quoted separately.</p>
    <p>If you decline a higher price, you may choose a narrower scope at the booked price or end the appointment. Ending the appointment in that situation is a customer cancellation under {section("cancelling", 5)}.</p>
    <p>Ceramic coating, paint enhancement, paint correction, and shampoo or extraction are quoted individually after assessment. Your quote states the price and included work. Maintenance Details are for vehicles maintained through regular visits; vehicles beyond maintenance condition require Full or Premium Detail pricing, subject to your approval before work begins.</p>
  </>],
  ["results", "What to expect from results", <>
    <p>We work carefully, but detailing may not fully remove permanent stains, sun damage, deep odors, worn or faded materials, or scratches through the clear coat. Paint correction reduces swirls and scratches; results depend on paint thickness and condition and do not guarantee perfect paint.</p>
    <p>Interior surfaces and carpets may remain damp for several hours. Wax, sealant, and coating protection periods are estimates and depend on use, weather, and maintenance. Ceramic coatings are not scratch-proof. Coating appointments require a covered, dry location. Keep the vehicle away from water and weather for the cure time we specify, and follow the care instructions we provide.</p>
  </>],
  ["booking", "Booking, deposit, and payment", <>
    <p>Online bookings require a <strong>${depositDollars} deposit</strong> through Stripe’s secure checkout. We hold the selected time for {holdMinutes} minutes while payment is completed. The booking is confirmed once the deposit is paid. Your deposit is credited toward the total service price.</p>
    <p>First-time customers receive <strong>${firstVisitDiscount} off one Full or Premium Detail</strong>. The discount is applied automatically to the first qualifying booking using an email address and phone number that have not previously booked with us. It is limited to one use per customer and cannot be combined with another offer. We may remove a repeat claim made using different contact details.</p>
    <p>The remaining balance is due when the work is finished, using a payment method we accept at the appointment.</p>
  </>],
  ["cancelling", "Cancelling or changing your appointment", <>
    <p><strong>Customer cancellations:</strong> You may cancel through My appointments at <a href="/appointment">www.camotivedetailing.com/appointment</a>. If you cancel, <strong>the ${depositDollars} deposit is non-refundable</strong>, subject to applicable law. It covers the time reserved for you and the resulting loss of availability for other customers.</p>
    <p><strong>Rescheduling:</strong> Call or text <strong>{phone}</strong> at least 24 hours before your appointment. We will transfer your appointment and deposit to another available time. With less than 24 hours’ notice, a change is treated as a cancellation, although we will try to work with you.</p>
    <p>Your appointment also counts as a customer cancellation, and the deposit is retained, if we cannot perform the work because:</p>
    <ul>
      <li>You are absent and cannot be reached within 20 minutes of our arrival; or</li>
      <li>We cannot access the vehicle, keys, or required water and power.</li>
    </ul>
  </>],
  ["our-cancellations", "If we need to cancel or reschedule", <>
    <p>Rain, unsafe weather, illness, emergencies, or vehicle or equipment problems may require us to cancel or move an appointment. We will contact you as early as possible.</p>
    <p>If we cancel or require rescheduling, you may choose a new available time at no additional charge with your deposit transferred, or a <strong>full deposit refund</strong>. If we cancel and do not rebook, we refund your deposit in full. Interior-only work can often proceed in the rain.</p>
  </>],
  ["arrival", "Arrival windows and timing", <>
    <p>Appointments use the following arrival windows, in San Antonio local time:</p>
    <dl className="terms-windows">{bookingTimes.map(start => <div key={start}><dt>{windowName(start)}</dt> <dd>{slotLabel[start]}</dd></div>)}</dl>
    <p>We aim to arrive at the beginning of your window. Traffic or earlier jobs may cause delays, and we will keep you updated. Completion times depend on the vehicle’s size, condition, and selected services. All timing estimates are approximate.</p>
  </>],
  ["your-part", "Your responsibilities", <>
    <p>By booking, you confirm that:</p>
    <ul>
      <li>You own the vehicle or have the owner’s permission to have it detailed.</li>
      <li>You have permission for work at the location, including any required HOA, apartment, building, or workplace approval, and will provide gate codes and parking instructions.</li>
      <li>An outdoor water connection and power outlet are within reach, and you authorize reasonable use of both.</li>
      <li>The vehicle is in a safe location with room to work around it.</li>
      <li>Before work starts, you will disclose existing damage; loose or fragile parts; aftermarket wraps, film, or paint protection film; repainted panels; electrical problems; and any other relevant condition.</li>
    </ul>
    <p>Keep children and pets away from the work area.</p>
  </>],
  ["belongings", "Personal belongings", <>
    <p>Remove money, valuables, documents, and personal items before we arrive. We will gather loose items we find and leave them in the vehicle. To the extent permitted by law and subject to {section("claims", 11)}, we are not responsible for belongings left in the vehicle, including loss or damage during cleaning.</p>
  </>],
  ["condition", "Vehicle condition and existing damage", <>
    <p>We may inspect and photograph the vehicle before work begins to document its condition. We are not responsible for pre-existing damage or damage caused by a pre-existing condition. Examples include failing or thin clear coat; prior repaints or touch-ups; rock chips or rust; loose, brittle, or sun-damaged trim, plastics, seals, or emblems; worn or torn upholstery; conditions of aftermarket parts, wraps, film, or decals; and existing electrical, sensor, or mechanical faults.</p>
    <p>We take care during engine bay cleaning and protect sensitive components. On older vehicles or vehicles with existing electrical issues, you accept risks arising from those pre-existing conditions. This does not override the protections in {section("claims", 11)}.</p>
  </>],
  ["claims", "Service concerns, damage, and liability", <>
    <p><strong>Service concerns:</strong> Tell us before we leave or within 24 hours if you are unhappy with part of the work. We will return to address the issue at no charge, subject to the result limitations in {section("results", 3)}.</p>
    <p><strong>Damage concerns:</strong> If you believe we damaged your vehicle or property, notify us within 48 hours, provide photos, and allow us to inspect it before repairs are made. These reporting periods support prompt resolution and do not waive legal rights or shorten a legally applicable claim period.</p>
    <p>If we are responsible, we will arrange a repair or pay its reasonable cost, at our choice, subject to applicable law and the following limitations.</p>
    <p><strong>LIMITATION OF LIABILITY: To the extent permitted by law, our total liability for an appointment is limited to the amount you paid for that appointment. We are not liable for indirect losses, including loss of vehicle use, rental costs, or lost time.</strong></p>
    <p><strong>Nothing in this agreement waives rights or remedies that cannot lawfully be waived, including applicable Texas consumer protections, or limits liability for our gross negligence or willful misconduct.</strong></p>
  </>],
  ["photos", "Photos and videos", <>
    <p>We may photograph or film the vehicle and our work to document its condition and show our work on our website and social media. We do not show license plates or personal details. If you do not want your vehicle shown publicly, tell us or tick the opt-out on a printed copy of this agreement. This does not prevent condition documentation.</p>
  </>],
  ["privacy", "Your information", <>
    <p>We use your name, phone number, email, address, and vehicle details to schedule and perform services, send confirmations and appointment reminders, and contact you about your appointment. Stripe processes deposits; we do not see or store your card number.</p>
    <p>Your details are stored encrypted. Booking records are deleted automatically approximately {Math.round(RECORD_RETENTION_DAYS / 30)} months after the appointment. We do not sell your information or send marketing messages without your permission.</p>
  </>],
  ["law", "Disputes and Texas law", <>
    <p>Please contact us first about a dispute so we can try to resolve it. Texas law governs this agreement. To the extent permitted by applicable law, disputes will be handled in the courts of Bexar County, Texas, including justice (small claims) court.</p>
  </>],
  ["changes", "Changes to these terms", <>
    <p>We may update these terms. The effective date identifies the version, and each booking is governed by the version accepted when it was made.</p>
  </>],
  ["contact", "Contact us", <>
    <p>Call or text <strong>{phone}</strong>, or reply to one of your booking emails.<br />Website: <a href="https://www.camotivedetailing.com">www.camotivedetailing.com</a></p>
  </>],
];

export default function TermsOfService() {
  return <section className="section terms" aria-labelledby="terms-summary">
    <aside className="terms-toc" aria-label="Sections">
      <ol>{sections.map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ol>
    </aside>
    <div className="terms-body">
      <p className="terms-effective">Effective {TERMS_EFFECTIVE}</p>
      <div className="terms-summary">
        <h2 id="terms-summary">The short version</h2>
        <ul>
          <li>A <strong>${depositDollars} deposit</strong> confirms your online booking and is credited toward your total.</li>
          <li><strong>If you cancel, the deposit is non-refundable.</strong> If we cancel, choose a full deposit refund or transfer to a new appointment.</li>
          <li>We confirm the final price <strong>before starting</strong>. The remaining balance is due when the work is finished.</li>
          <li>Provide water and power within reach, remove valuables, and disclose existing damage.</li>
          <li>Tell us about service concerns before we leave or within 24 hours so we can return to address them at no charge.</li>
        </ul>
        <p>This summary is for convenience. The full terms below govern your appointment.</p>
      </div>
      {sections.map(([id, title, body], i) => <article key={id} id={id} className="terms-section">
        <h2><span>{i + 1}</span> {title}</h2>{body}
      </article>)}
    </div>
  </section>;
}
