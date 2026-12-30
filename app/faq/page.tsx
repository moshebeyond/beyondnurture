import PageShell from "../PageShell";

export const metadata = { title: "FAQ", description: "Answers about booking, payments, background checks and cancellations on Nurtche." };

const QA: [string, string][] = [
  ["How fast can I book?", "You can send a booking request in under two minutes: pick a service, city, date and time, choose a caregiver and send the request. Many caregivers reply within minutes, and their average reply time is shown on their card."],
  ["How are caregivers reviewed?", "Caregivers create their own profiles, and we review each one before it appears on the site. We are rolling out background checks, which include identity verification, and they will show as a badge on caregiver profiles. Screening reduces risk but cannot guarantee anyone's conduct, so please also read reviews and message caregivers before you book."],
  ["When am I charged?", "You are charged when the caregiver accepts your booking, not when you send the request. You can cancel a request at any time before it is accepted."],
  ["Can I cancel?", "Yes. After a caregiver accepts, you can cancel free up to the number of hours before the job that the caregiver sets (shown on their card and when you book). After that the booking can no longer be cancelled online."],
  ["When do caregivers get paid?", "Caregivers are paid when the customer marks the job complete, or automatically 36 hours after the job ends. New customers may have an extra hold on their first booking."],
  ["What does it cost?", "Caregivers set their own hourly price. Customers pay that price plus any sales tax that applies. Nurtche keeps a 20% service fee from the caregiver's price."],
  ["How do reviews work?", "After a completed job, customers can review the caregiver and caregivers can review the customer. Caregiver reviews, ratings and reply times are public. A customer's reviews are visible only to caregivers who receive a booking request from that customer."],
  ["Where is Nurtche available?", "We are starting in New York City, with pet sitting, housekeeping, babysitting and senior assistance. Check back soon as we open new neighbourhoods."],
  ["How do I become a caregiver?", "Create an account, choose \"I give care\" and fill in your details. Once you are approved you can set your price, add a photo and bio, set the days and hours you are available and choose how far you will travel."],
  ["What is the caregiver referral program?", "Every caregiver gets a personal QR code and link for a bumper sticker. When someone signs up as a customer through it and completes bookings, the caregiver earns commission. Details are in the caregiver dashboard."],
  ["Is this for emergencies?", "No. If someone is in danger or you have a medical or animal emergency, call 911 or your local emergency number."],
];

export default function FAQ() {
  return (
    <PageShell title="Frequently asked questions">
      <div className="space-y-3">
        {QA.map(([q, a]) => (
          <details key={q} className="rounded-xl border border-[#D9DFCB] bg-white p-4">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-2 text-[#5B6B5F]">{a}</p>
          </details>
        ))}
      </div>
      <p>Still stuck? <a href="/contact">Contact us</a>.</p>
    </PageShell>
  );
}
