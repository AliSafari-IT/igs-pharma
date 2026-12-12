import { isDomainError } from "@igs/kernel";
import { type LegalDocumentHistory, listLegalDocuments } from "@igs/module-pharmacy";
import { Alert, Badge, Container, Link, Stack } from "@igs/ui";

import { LEGAL_DESCRIPTION, LEGAL_TITLE } from "../../../components/legal-labels";
import { PageHeader } from "../../../components/page-header";
import { formatMoment } from "../../../components/stock-labels";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "Legal texts · IGS-Pharma Platform" };

/**
 * Legal texts: the shop's terms, privacy and cookie pages, each versioned (a draft, the published
 * version, the superseded ones kept for good). The owner writes and publishes them; publishing needs
 * a fresh passkey check and everything is audited.
 */
export default async function LegalTextsPage() {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let documents: LegalDocumentHistory[] = [];
  let error: string | null = null;
  try {
    documents = await listLegalDocuments({}, actor);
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
            title="Legal texts"
            description="The terms and conditions, privacy policy and cookie policy the shop shows, in all four languages. Every published version is kept, so you can always show which text applied on a given day."
          />
          {error ? (
            <Alert variant="error" title="You can't see the legal texts">
              Only the owner manages the legal texts.
            </Alert>
          ) : (
            <ul className="grid gap-4 md:grid-cols-3" data-testid="legal-documents">
              {documents.map(({ document, published, draft }) => (
                <li
                  key={document}
                  className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                >
                  <h2 className="font-display text-xl font-medium">{LEGAL_TITLE[document]}</h2>
                  <p className="text-sm text-[var(--color-text-subtle)]">
                    {LEGAL_DESCRIPTION[document]}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {published ? (
                      <Badge variant="success">Version {published.version} in force</Badge>
                    ) : (
                      <Badge variant="amber">Built-in draft shown</Badge>
                    )}
                    {draft ? <Badge variant="amber">Draft {draft.version} open</Badge> : null}
                  </div>
                  <p className="text-sm">
                    {published?.publishedAt
                      ? `Published ${formatMoment(published.publishedAt)}.`
                      : "Not published yet."}
                  </p>
                  <Link href={`/settings/legal/${document}`} className="mt-auto font-semibold">
                    {draft
                      ? "Continue the draft"
                      : published
                        ? "Edit or view history"
                        : "Review and publish"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Alert variant="info" title="Before the shop opens">
            Have the pharmacy's counsel approve the texts. The launch checklist keeps the shop
            closed until the legal texts are confirmed as final.
          </Alert>
        </Stack>
      </main>
    </Container>
  );
}
