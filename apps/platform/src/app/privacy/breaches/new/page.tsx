import { Container, Stack } from "@igs/ui";

import { BreachForm } from "../../../../components/breach-form";
import { isoToBrusselsInput } from "../../../../components/breach-labels";
import { PageHeader } from "../../../../components/page-header";
import { requireStaffActor } from "../../../../server/actor";

export const metadata = { title: "Log a data breach · IGS-Pharma Platform" };

/** Log a breach (GDPR art. 33(5)). What is not known yet can be added later. */
export default async function NewBreachPage() {
  await requireStaffActor();
  const now = isoToBrusselsInput(new Date());
  return (
    <Container asChild size="md">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            title="Log a data breach"
            back={{ href: "/privacy/breaches", label: "Back to data breaches" }}
            description="Log it now with what you know; you can complete the facts as you learn more."
          />
          <BreachForm
            now={now}
            initial={{
              title: "",
              awareAt: now,
              occurredAt: "",
              natures: [],
              dataCategories: [],
              description: "",
              subjectsApprox: "",
              recordsApprox: "",
              consequences: "",
              measures: "",
            }}
          />
        </Stack>
      </main>
    </Container>
  );
}
