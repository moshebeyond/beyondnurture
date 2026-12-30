import PageShell from "../PageShell";

export const metadata = { title: "Delete your account", robots: { index: false } };

export default function DeleteAccount() {
  return (
    <PageShell title="Delete your Nurtche account" intro="You can delete your account and your data at any time.">
      <h2>In the app</h2>
      <ol className="list-decimal space-y-1 pl-6">
        <li>Log in to the Nurtche app.</li>
        <li>Open the <b>Account</b> tab.</li>
        <li>Tap <b>Delete my account</b> and confirm.</li>
      </ol>
      <h2>On the website</h2>
      <ol className="list-decimal space-y-1 pl-6">
        <li>Log in at <a href="/login">nurtche.com/login</a>.</li>
        <li>Open <a href="/settings/security">Settings, then Security</a>.</li>
        <li>Choose <b>Delete my account</b> and confirm.</li>
      </ol>
      <h2>Can&apos;t log in?</h2>
      <p>
        Email <a href="mailto:hello@nurtche.com">hello@nurtche.com</a> from the address on your account, or use our{" "}
        <a href="/contact">contact form</a>, and we will delete your account.
      </p>
      <h2>What is deleted</h2>
      <p>
        Deleting your account removes your profile, photos, videos, messages and saved details, and cancels your login. We keep
        only what the law requires us to keep, such as payment and tax records for completed bookings, and we remove personal
        details from those where we can. See our <a href="/privacy">Privacy Policy</a>.
      </p>
    </PageShell>
  );
}
