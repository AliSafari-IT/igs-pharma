import { PHARMACY_IDENTITY, type PharmacyIdentity } from "@igs/config";
import { LEGAL_LOCALES, fillPlaceholders, isLegalDocument } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { type StaffMember, listStaff } from "@igs/module-identity";
import {
  type LegalDocumentHistory,
  type LegalVersion,
  builtInVersion,
  getLegalVersion,
  getPublicPharmacyIdentity,
  listLegalDocuments,
} from "@igs/module-pharmacy";
import { Alert, Badge, Container, Link, RichText, Stack } from "@igs/ui";
import { notFound } from "next/navigation";

import { LegalEditor } from "../../../../components/legal-editor";
import {
  LANGUAGE,
  LEGAL_DESCRIPTION,
  LEGAL_TITLE,
  STATUS_BADGE,
  STATUS_LABEL,
  legalErrorMessage,
} from "../../../../components/legal-labels";
import { PageHeader } from "../../../../components/page-header";
import { formatMoment } from "../../../../components/stock-labels";
import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";
import { storefrontUrl } from "../../../../server/storefront-url";

interface Props {
  readonly params: Promise<{ doc: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  const { doc } = await params;
  return {
    title: `${isLegalDocument(doc) ? LEGAL_TITLE[doc] : "Legal text"} · IGS-Pharma Platform`,
  };
}

const one = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;
const versionParam = (value: string | undefined): number | undefined =>
  value !== undefined && /^\d{1,6}$/.test(value) ? Number(value) : undefined;

/**
 * One legal text (terms, privacy or cookies): what is in force, the editor (the open draft, or a new
 * draft starting from the published text, the built-in draft or any older version: `?from=`), and the
 * full history. An old version opens read-only (`?version=`). Published and superseded versions are
 * never changed or deleted: they record what the shop showed. The owner only.
 */
export default async function LegalDocumentPage({ params, searchParams }: Props) {
  const { doc } = await params;
  if (!isLegalDocument(doc)) notFound();
  const query = await searchParams;
  const actor = await requireStaffActor();
  await ensureKernelConfigured();

  let history: LegalDocumentHistory | undefined;
  let identity: PharmacyIdentity = PHARMACY_IDENTITY;
  let staff: readonly StaffMember[] = [];
  let error: string | null = null;
  try {
    history = (await listLegalDocuments({}, actor)).find((h) => h.document === doc);
    identity = await getPublicPharmacyIdentity({}, actor);
    staff = await listStaff({}, actor).catch(() => []);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }

  const back = { href: "/settings/legal", label: "Legal texts" };
  if (error || !history) {
    return (
      <Container asChild size="lg">
        <main className="py-10">
          <Stack gap={6}>
            <PageHeader back={back} title={LEGAL_TITLE[doc]} />
            <Alert variant="error" title="You can't see the legal texts">
              {legalErrorMessage(error ?? undefined)}
            </Alert>
          </Stack>
        </main>
      </Container>
    );
  }

  const names = new Map(staff.map((member) => [member.id, member.name]));
  const who = (id: string | null) => (id ? (names.get(id) ?? "a former staff member") : "");
  const { draft, published, versions } = history;
  const viewing = versionParam(one(query["version"]));
  const from = versionParam(one(query["from"]));
  const done = one(query["done"]);
  const doneVersion = versionParam(one(query["version"]));

  // read-only view of one version (not the open draft, which opens in the editor)
  const viewed =
    viewing !== undefined && done === undefined && viewing !== draft?.version
      ? await getLegalVersion({ document: doc, version: viewing }, actor)
      : undefined;

  // what the editor opens with
  const publishedText = published
    ? await getLegalVersion({ document: doc, version: published.version }, actor)
    : undefined;
  let start: LegalVersion | undefined;
  if (draft) start = await getLegalVersion({ document: doc, version: draft.version }, actor);
  else if (from !== undefined)
    start = await getLegalVersion({ document: doc, version: from }, actor);
  start ??= publishedText ?? builtInVersion(doc);
  const shopLink = storefrontUrl(`/nl/legal/${doc}`);

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={8}>
          <PageHeader
            back={back}
            title={LEGAL_TITLE[doc]}
            description={
              <>
                {LEGAL_DESCRIPTION[doc]}{" "}
                {shopLink ? (
                  <Link href={shopLink} target="_blank" rel="noopener noreferrer">
                    Open it in the shop
                  </Link>
                ) : null}
              </>
            }
          />

          {done === "published" ? (
            <Alert variant="success" title={`Version ${doneVersion} is published`}>
              The shop shows it now, in all four languages. The previous version is kept in the
              history below.
            </Alert>
          ) : done === "deleted" ? (
            <Alert variant="success" title={`Draft ${doneVersion} deleted`}>
              The shop is unchanged.
            </Alert>
          ) : null}

          <section aria-labelledby="legal-in-force" className="flex flex-col gap-2">
            <h2 id="legal-in-force" className="font-display text-2xl font-medium">
              In force
            </h2>
            {published ? (
              <p data-testid="legal-in-force">
                <Badge variant="success">Version {published.version}</Badge> published{" "}
                {published.publishedAt ? formatMoment(published.publishedAt) : ""}
                {published.publishedById ? ` by ${who(published.publishedById)}` : ""}.
              </p>
            ) : (
              <Alert variant="info" title="Nothing published yet">
                The shop shows the built-in draft text, marked as a draft. Review it (ideally with
                the pharmacy's counsel), adjust it below and publish it.
              </Alert>
            )}
          </section>

          {viewed ? (
            <section aria-labelledby="legal-viewed" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="legal-viewed" className="font-display text-2xl font-medium">
                  {viewed.version === 0 ? "Built-in draft" : `Version ${viewed.version}`}{" "}
                  {viewed.version > 0 ? (
                    <Badge variant={STATUS_BADGE[viewed.status]}>
                      {STATUS_LABEL[viewed.status]}
                    </Badge>
                  ) : null}
                </h2>
                <div className="flex flex-wrap gap-4">
                  {draft ? null : (
                    <Link href={`/settings/legal/${doc}?from=${viewed.version}#editor`}>
                      Start a new draft from this version
                    </Link>
                  )}
                  <Link href={`/settings/legal/${doc}`}>Close</Link>
                </div>
              </div>
              {viewed.changeNote ? <p>“{viewed.changeNote}”</p> : null}
              <p className="text-sm text-[var(--color-text-subtle)]">
                Read-only: a version that was published is a record of what the shop showed and is
                never changed.
              </p>
              {LEGAL_LOCALES.map((locale) => (
                <details
                  key={locale}
                  lang={locale}
                  className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4"
                >
                  <summary className="cursor-pointer font-semibold">{LANGUAGE[locale]}</summary>
                  <div className="mt-4">
                    <RichText source={fillPlaceholders(viewed.bodies[locale], identity, locale)} />
                  </div>
                </details>
              ))}
            </section>
          ) : null}

          <section id="editor" aria-labelledby="legal-editor-title" className="flex flex-col gap-4">
            <h2 id="legal-editor-title" className="font-display text-2xl font-medium">
              {draft
                ? `Draft, version ${draft.version}`
                : `New version, starting from ${
                    start.version === 0 ? "the built-in draft" : `version ${start.version}`
                  }`}
            </h2>
            <p className="text-sm text-[var(--color-text-subtle)]">
              {draft
                ? `Last saved ${formatMoment(draft.updatedAt)} by ${who(draft.updatedById)}. Nothing changes in the shop until you publish it.`
                : "Saving creates a draft. Nothing changes in the shop until you publish it."}
            </p>
            <LegalEditor
              // a save keeps the editor (and its message); a new starting point, a publish or a
              // delete (each a navigation) opens it afresh
              key={`${doc}-${from ?? ""}-${done ?? ""}-${doneVersion ?? ""}`}
              document={doc}
              bodies={start.bodies}
              changeNote={draft ? start.changeNote : ""}
              rev={draft?.rev ?? 0}
              published={publishedText?.bodies ?? null}
              identity={identity}
            />
          </section>

          <section aria-labelledby="legal-history" className="flex flex-col gap-3">
            <h2 id="legal-history" className="font-display text-2xl font-medium">
              History
            </h2>
            <div className="overflow-x-auto">
              <table
                className="w-full border-collapse text-left text-sm"
                data-testid="legal-history"
              >
                <thead>
                  <tr className="border-b-2 border-[var(--color-border)]">
                    <th scope="col" className="px-3 py-2">
                      Version
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2">
                      What changed
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Published
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Last change
                    </th>
                    <th scope="col" className="px-3 py-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v) => (
                    <tr key={v.version} className="border-b border-[var(--color-border)] align-top">
                      <td className="px-3 py-2 font-semibold">{v.version}</td>
                      <td className="px-3 py-2">
                        <Badge variant={STATUS_BADGE[v.status]}>{STATUS_LABEL[v.status]}</Badge>
                      </td>
                      <td className="px-3 py-2">{v.changeNote || "—"}</td>
                      <td className="px-3 py-2">
                        {v.publishedAt
                          ? `${formatMoment(v.publishedAt)} by ${who(v.publishedById)}`
                          : "—"}
                      </td>
                      <td className="px-3 py-2">
                        {formatMoment(v.updatedAt)} by {who(v.updatedById)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {v.status === "draft" ? (
                          <Link href="#editor">Edit</Link>
                        ) : (
                          <Link href={`/settings/legal/${doc}?version=${v.version}`}>View</Link>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="align-top">
                    <td className="px-3 py-2 font-semibold">0</td>
                    <td className="px-3 py-2">
                      <Badge variant="neutral">Built-in</Badge>
                    </td>
                    <td className="px-3 py-2">
                      The starting text that comes with the shop: a proposal, not reviewed by
                      counsel.
                    </td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Link href={`/settings/legal/${doc}?version=0`}>View</Link>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </Stack>
      </main>
    </Container>
  );
}
