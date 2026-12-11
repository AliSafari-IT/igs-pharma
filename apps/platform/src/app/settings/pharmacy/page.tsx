import { isDomainError } from "@igs/kernel";
import { type PharmacyDetails, getPharmacyDetails } from "@igs/module-pharmacy";
import { Alert, Container, Stack } from "@igs/ui";

import { PageHeader } from "../../../components/page-header";
import { PharmacyDetailsForm } from "../../../components/pharmacy-details-form";
import { pharmacyErrorMessage } from "../../../components/pharmacy-labels";
import { formatMoment } from "../../../components/stock-labels";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "Pharmacy details · IGS-Pharma Platform" };

/**
 * Pharmacy details (igs-pharma#259): what the shop shows about who runs it (footer, "find your
 * pharmacy", checkout, app). Only the owner sees and changes it; a change needs a fresh passkey check
 * and is audited.
 */
export default async function PharmacyDetailsPage() {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let details: PharmacyDetails | null = null;
  let error: string | null = null;
  try {
    details = await getPharmacyDetails({}, actor);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            back={{ href: "/settings", label: "All settings" }}
            title="Pharmacy details"
            description="Who runs the shop, where it is and when it is open. Customers see these on every page of the shop, in the checkout and in the app; Belgian law requires them."
          />
          {error || !details ? (
            <Alert variant="error" title="You can't see the pharmacy details">
              {pharmacyErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              {details.isDefault ? (
                <Alert variant="info" title="Nothing saved yet">
                  The shop shows placeholders in [brackets]. Replace them with the real details and
                  save; tick the confirmation once everything is final.
                </Alert>
              ) : details.identity.isPlaceholder ? (
                <Alert variant="info" title="Saved as a draft">
                  The shop still marks these details as placeholders until you confirm them.
                </Alert>
              ) : (
                <p data-testid="pharmacy-details-updated">
                  Confirmed. Last changed{" "}
                  {details.updatedAt ? formatMoment(details.updatedAt) : "never"}.
                </p>
              )}
              <PharmacyDetailsForm identity={details.identity} version={details.version} />
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
