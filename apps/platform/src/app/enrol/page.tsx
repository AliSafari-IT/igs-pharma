import { redirect } from "next/navigation";

import { AuthFrame } from "../../components/auth-frame";
import { RedeemEnrolment } from "../../components/redeem-enrolment";
import { currentStaffAuthMode } from "../../server/actor";

export const metadata = { title: "Welcome · IGS-Pharma Platform" };

/** Landing page of a bootstrap enrolment link (36b): `/enrol#token=…`. */
export default function EnrolPage() {
  // STAFF_AUTH_MODE=app-auth (#254): no enrolment links; staff without a passkey sign in with an e-mail
  // code on the sign-in page and set one up there
  if (currentStaffAuthMode() === "app-auth") redirect("/sign-in");
  return (
    <AuthFrame title="Welcome to the back-office">
      <p className="text-[var(--color-text-muted)]">
        Next you set up 2-step login, so only you can sign in to your account.
      </p>
      <RedeemEnrolment />
    </AuthFrame>
  );
}
