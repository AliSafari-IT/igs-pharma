import { hasPermission } from "@igs/rbac";
import { Alert, Badge, type BadgeVariant, Container, EmptyState, Link, Stack } from "@igs/ui";

import { addDays, auditHref, brusselsDay } from "../../components/audit-labels";
import { ListSearch } from "../../components/list-search";
import { PageHeader } from "../../components/page-header";
import { formatMoment } from "../../components/stock-labels";
import {
  SETTINGS_GROUPS,
  type SettingsCard,
  type SettingsTone,
  matchesSearch,
  needingAttention,
} from "../../lib/settings-hub";
import { requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";
import { SETTINGS_OVERVIEW_PERMISSIONS, loadSettingsOverview } from "../../server/settings";

export const metadata = { title: "Settings · IGS-Pharma Platform" };

const TONE_BADGE: Record<SettingsTone, BadgeVariant> = {
  ok: "success",
  attention: "amber",
  off: "neutral",
  error: "error",
};

interface Props {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The settings overview: every setting this member may change, on one page, with what each is set
 * to now and which still need someone. Read-only: each setting is changed on its own page, through
 * its own command, permission and passkey check (see `lib/settings-hub.ts`).
 */
export default async function SettingsPage({ searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const params = await searchParams;
  const raw = params["q"];
  const q = ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim().slice(0, 100);

  if (!SETTINGS_OVERVIEW_PERMISSIONS.some((p) => hasPermission(actor.roles, p))) {
    return (
      <Container asChild size="lg">
        <main className="py-10">
          <Stack gap={6}>
            <PageHeader title="Settings" />
            <Alert variant="error" title="You can't see the settings">
              Your role changes no shop settings. Your own sign-in is on{" "}
              <Link href="/account">your account page</Link>.
            </Alert>
          </Stack>
        </main>
      </Container>
    );
  }

  const now = new Date();
  const overview = await loadSettingsOverview(actor, now);
  const attention = needingAttention(overview.cards);
  const shown = overview.cards.filter((card) => matchesSearch(card, q));
  const today = brusselsDay(now);
  // the audit trail searches at most a year at a time
  const historyHref = (action: string) =>
    auditHref({ fromDay: addDays(today, -365), toDay: today, action, refused: false, page: 1 }, 1);

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            title="Settings"
            description="Everything the back-office lets you set, what it is set to now, and what still needs you. Open a card to change it: each change is checked and recorded on its own page."
          />

          {attention.length > 0 ? (
            <Alert
              variant="info"
              title={`${attention.length} ${attention.length === 1 ? "setting needs" : "settings need"} attention`}
              data-testid="settings-attention"
            >
              <ul className="mt-1 list-disc pl-5">
                {attention.map((card) => (
                  <li key={card.id}>
                    <Link href={`#settings-${card.id}`}>{card.title}</Link>: {card.status?.label}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : (
            <Alert variant="success" title="Everything here is set up" data-testid="settings-ok">
              No setting you can change is waiting for an answer.
            </Alert>
          )}

          <ListSearch action="/settings" id="settings-search" label="Find a setting" q={q} />

          {shown.length === 0 ? (
            <EmptyState title="No setting matches your search">
              Try another word, for example "opening hours", "free delivery" or "passkey".
            </EmptyState>
          ) : (
            SETTINGS_GROUPS.map((group) => {
              const cards = shown.filter((card) => card.group === group.id);
              if (cards.length === 0) return null;
              return (
                <section
                  key={group.id}
                  aria-labelledby={`settings-group-${group.id}`}
                  className="flex flex-col gap-3"
                >
                  <h2
                    id={`settings-group-${group.id}`}
                    className="font-display text-2xl font-medium"
                  >
                    {group.label}
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {cards.map((card) => (
                      <SettingsCardView
                        key={card.id}
                        card={card}
                        history={
                          overview.canReadAudit && card.historyAction
                            ? historyHref(card.historyAction)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                  {group.id === "server" && overview.serverSettings ? (
                    <details
                      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] p-4"
                      data-testid="server-settings"
                    >
                      <summary className="cursor-pointer font-medium">
                        Every server setting of this back-office
                      </summary>
                      <p className="mt-2 text-sm text-[var(--color-text-subtle)]">
                        Only whether each is set. Secrets are never shown, here or anywhere else in
                        the back-office. The webshop and the worker run with their own settings.
                      </p>
                      <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        {overview.serverSettings.map((setting) => (
                          <li
                            key={setting.name}
                            className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] py-1"
                          >
                            <code className="text-sm break-all">{setting.name}</code>
                            <span className="flex shrink-0 gap-2">
                              {setting.sensitive ? <Badge variant="neutral">Secret</Badge> : null}
                              <Badge variant={setting.set ? "success" : "neutral"}>
                                {setting.set ? "Set" : "Not set"}
                              </Badge>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </section>
              );
            })
          )}
        </Stack>
      </main>
    </Container>
  );
}

function SettingsCardView({
  card,
  history,
}: {
  readonly card: SettingsCard;
  readonly history: string | undefined;
}) {
  return (
    <article
      id={`settings-${card.id}`}
      aria-labelledby={`settings-${card.id}-title`}
      data-testid={`settings-card-${card.id}`}
      data-tone={card.status?.tone}
      className="flex scroll-mt-6 flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`settings-${card.id}-title`} className="font-display text-lg font-semibold">
          {card.title}
        </h3>
        {card.status ? (
          <Badge variant={TONE_BADGE[card.status.tone]}>{card.status.label}</Badge>
        ) : null}
      </div>
      <p className="text-[var(--color-text-subtle)]">{card.description}</p>
      {card.facts.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {card.facts.map((fact, i) => (
            <div key={`${fact.label}-${i}`} className="contents">
              <dt className="text-[var(--color-text-subtle)]">{fact.label}</dt>
              <dd className="font-medium break-words">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {card.updatedAt !== undefined ? (
        <p className="text-xs text-[var(--color-text-subtle)]">
          {card.updatedAt ? `Last changed ${formatMoment(card.updatedAt)}` : "Never changed"}
        </p>
      ) : null}
      {card.href || history ? (
        <div className="mt-auto flex flex-wrap gap-x-6">
          {card.href ? (
            <Link href={card.href} className="inline-flex min-h-[44px] items-center">
              {card.linkLabel ?? `Open ${card.title.toLowerCase()}`}
            </Link>
          ) : null}
          {history ? (
            <Link href={history} className="inline-flex min-h-[44px] items-center">
              History<span className="sr-only"> of {card.title.toLowerCase()}</span>
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
