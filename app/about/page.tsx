import PageShell from "../PageShell";

export const metadata = { title: "About", description: "Nurtche is a New York City marketplace connecting families with trusted, background-checked neighbours for senior assistance, babysitting, pet sitting and housekeeping." };

export default function About() {
  return (
    <PageShell title="About Nurtche" intro="A neighbourhood marketplace for the people and pets you care about most.">
      <p>
        Nurtche connects people who need care with independent caregivers who live nearby. We offer pet sitting, housekeeping,
        babysitting and senior assistance, and one account lets you both book care and give care.
      </p>
      <h2>Why we built it</h2>
      <p>
        Finding someone you can trust with your pet, your home or your family should not take days of asking around.
        We built one place where you can see who is available, what they charge, how fast they reply and what others
        say about them, then send a booking request in under two minutes.
      </p>
      <h2>How it works</h2>
      <ul>
        <li>Caregivers sign up, share their details and are reviewed before they appear on the site.</li>
        <li>Customers search by service, city, date and time, message caregivers and send a booking request.</li>
        <li>The caregiver accepts the booking. Customers can cancel up to the window each caregiver sets before the job starts.</li>
        <li>After the job, both sides can leave an honest review.</li>
      </ul>
      <h2>What we stand for</h2>
      <ul>
        <li><b>Trust first.</b> Identity and background screening for every caregiver before bookings begin.</li>
        <li><b>Honesty.</b> Public reviews and public reply times, so you can see how a caregiver really works.</li>
        <li><b>Fair pay.</b> Caregivers set their own prices and keep 85% of what they charge.</li>
      </ul>
    </PageShell>
  );
}
