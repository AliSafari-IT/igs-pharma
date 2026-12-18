import { isDomainError } from "@igs/kernel";
import { type ProcessingActivityView, getProcessingActivity } from "@igs/module-privacy";
import { Alert, Container, Link, Stack } from "@igs/ui";

import { ActivityForm, ArchiveActivityButton } from "../../../../components/activity-form";
import { breachErrorMessage } from "../../../../components/breach-labels";
import { PageHeader } from "../../../../components/page-header";
import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "Processing activity · IGS-Pharma Platform" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ActivityPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  let activity: ProcessingActivityView | null = null;
  let error: string | null = UUID.test(id) ? null : "privacy.activity_not_found";
  if (!error) {
    try {
      activity = await getProcessingActivity({ activityId: id }, actor);
    } catch (e) {
      if (!isDomainError(e)) throw e;
      error = e.code;
    }
  }
  if (activity?.archivedAt) error = "privacy.activity_archived";
  return (
    <Container asChild size="md">
      <main className="py-10">
        <Stack gap={6}>
          {error ? (
            <>
              <Link href="/privacy/register">Back to the register</Link>
              <Alert variant="error" title="You can't edit this activity">
                {breachErrorMessage(error)}
              </Alert>
            </>
          ) : null}
          {activity && !error ? (
            <>
              <PageHeader
                title={activity.name}
                back={{ href: "/privacy/register", label: "Back to the register" }}
              />
              <ActivityForm
                activityId={activity.id}
                initial={{
                  ...activity,
                  art9Condition: activity.art9Condition ?? "",
                  transfers: activity.transfers ?? "",
                }}
              />
              <ArchiveActivityButton activityId={activity.id} />
            </>
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
