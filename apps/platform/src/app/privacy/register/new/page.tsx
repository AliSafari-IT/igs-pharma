import { Container, Stack } from "@igs/ui";

import { ActivityForm } from "../../../../components/activity-form";
import { PageHeader } from "../../../../components/page-header";
import { requireStaffActor } from "../../../../server/actor";

export const metadata = { title: "Add processing activity · IGS-Pharma Platform" };

export default async function NewActivityPage() {
  await requireStaffActor();
  return (
    <Container asChild size="md">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            title="Add processing activity"
            back={{ href: "/privacy/register", label: "Back to the register" }}
          />
          <ActivityForm
            initial={{
              name: "",
              purpose: "",
              lawfulBasis: "contract",
              art9Condition: "",
              dataSubjects: "",
              dataCategories: [],
              recipients: "",
              transfers: "",
              retention: "",
              security: "",
            }}
          />
        </Stack>
      </main>
    </Container>
  );
}
