import { Suspense } from "react";
import { redirect } from "next/navigation";

async function Go({ params }: { params: Promise<{ code: string }> }): Promise<null> {
  const { code } = await params;
  const clean = code.replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase();
  redirect(`/signup?role=customer&ref=${clean}`);
  return null;
}

// Bumper-sticker QR codes point here: /r/CODE
export default function Referral({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={null}>
      <Go params={params} />
    </Suspense>
  );
}
