"use client";

import { Alert, Button, Label, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useEffect, useState } from "react";

import { type EmailFormState, sendCampaignAction } from "../app/emails/actions";
import { emailErrorMessage } from "./email-labels";

interface Props {
  readonly templateId: string;
  /** Promotions and newsletters reach opted-in customers only. */
  readonly marketing: boolean;
  readonly activeCustomers: number;
  readonly marketingOptIn: number;
  /** `?to=` from a customer's page: the list starts with that address. */
  readonly initialAddresses?: string;
}

/** A `datetime-local` value one hour from now, in the browser's time zone. */
function inAnHour(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * The send form (igs-pharma#298): who (chosen addresses or every customer), when (now or later),
 * then "Check who gets it", which counts without sending, and only then the send button with that
 * number on it. Changing anything asks for a new check.
 */
export function EmailSendForm({
  templateId,
  marketing,
  activeCustomers,
  marketingOptIn,
  initialAddresses = "",
}: Props) {
  const [state, action, pending] = useActionState(sendCampaignAction, {} as EmailFormState);
  const [audience, setAudience] = useState<"addresses" | "all_customers">("addresses");
  const [addresses, setAddresses] = useState(initialAddresses);
  const [timing, setTiming] = useState<"now" | "later">("now");
  const [scheduledAt, setScheduledAt] = useState("");
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [submissionId] = useState(() => crypto.randomUUID());

  const key = JSON.stringify({ audience, addresses, timing, scheduledAt });
  // the check answered for the form as it was when it was asked: remember which form that was
  const [askedFor, setAskedFor] = useState<string | null>(null);
  useEffect(() => {
    if (state.done === "checked") setCheckedFor(askedFor);
  }, [state, askedFor]);
  useEffect(() => {
    if (timing === "later" && !scheduledAt) setScheduledAt(inAnHour());
  }, [timing, scheduledAt]);
  const checked = checkedFor === key && state.preview ? state.preview : null;

  return (
    <form
      action={action}
      onSubmit={() => setAskedFor(key)}
      noValidate
      data-testid="email-send-form"
    >
      <Stack gap={6}>
        <input type="hidden" name="templateId" value={templateId} />
        <input type="hidden" name="submissionId" value={submissionId} />
        {/* the ISO moment of the browser's local time: the server has no time zone of the person */}
        <input
          type="hidden"
          name="scheduledAt"
          value={
            timing === "later" && scheduledAt && !Number.isNaN(new Date(scheduledAt).getTime())
              ? new Date(scheduledAt).toISOString()
              : ""
          }
        />

        <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
          <legend className="px-1 font-display text-xl font-semibold">To whom</legend>
          {marketing ? (
            <Alert variant="info" title="Only customers who agreed">
              This is a promotion or newsletter: only customers who agreed to receive news and
              offers by e-mail get it ({marketingOptIn} of {activeCustomers} today). The others are
              left out, also when you type their address.
            </Alert>
          ) : null}
          <label className="flex items-start gap-3">
            <input
              type="radio"
              name="audience"
              value="addresses"
              checked={audience === "addresses"}
              onChange={() => setAudience("addresses")}
              className="mt-1 size-5"
              data-testid="email-audience-addresses"
            />
            <span>
              <span className="font-semibold">One customer or a group</span>
              <br />
              <span className="text-sm text-[var(--color-text-subtle)]">
                Their e-mail addresses, one per line (up to 500).
              </span>
            </span>
          </label>
          {audience === "addresses" ? (
            <div className="flex flex-col gap-1.5 pl-8">
              <Label htmlFor="email-addresses">E-mail addresses</Label>
              <Textarea
                id="email-addresses"
                name="addresses"
                rows={6}
                value={addresses}
                onChange={(event) => setAddresses(event.target.value)}
                placeholder={"marie@example.be\njan@example.be"}
                invalid={
                  Boolean(state.fields?.["addresses"]) ||
                  Boolean(state.error === "messaging.addresses_invalid")
                }
                data-testid="email-addresses"
                className="font-mono text-sm"
              />
            </div>
          ) : null}
          <label className="flex items-start gap-3">
            <input
              type="radio"
              name="audience"
              value="all_customers"
              checked={audience === "all_customers"}
              onChange={() => setAudience("all_customers")}
              className="mt-1 size-5"
              data-testid="email-audience-all"
            />
            <span>
              <span className="font-semibold">All customers</span>
              <br />
              <span className="text-sm text-[var(--color-text-subtle)]">
                Every active webshop account
                {marketing ? " that agreed to offers" : ""} (
                {marketing ? marketingOptIn : activeCustomers} today).
              </span>
            </span>
          </label>
        </fieldset>

        <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
          <legend className="px-1 font-display text-xl font-semibold">When</legend>
          <div className="flex flex-wrap gap-6">
            {(
              [
                ["now", "Right away"],
                ["later", "Later"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-3">
                <input
                  type="radio"
                  name="timing"
                  value={value}
                  checked={timing === value}
                  onChange={() => setTiming(value)}
                  className="size-5"
                />
                {label}
              </label>
            ))}
          </div>
          {timing === "later" ? (
            <TextField
              label="Send on"
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
              hint="In your time zone. You can cancel it until then."
              error={
                state.fields?.["scheduledAt"]
                  ? emailErrorMessage("messaging.campaign_invalid")
                  : undefined
              }
            />
          ) : null}
        </fieldset>

        {state.error ? (
          <Alert variant="error" title="Not sent">
            {emailErrorMessage(state.error)}
          </Alert>
        ) : null}

        {checked ? (
          <Alert
            variant="info"
            title={`${checked.recipients} ${checked.recipients === 1 ? "customer gets" : "customers get"} this e-mail`}
          >
            {checked.unknownAddresses > 0
              ? `${checked.unknownAddresses} address${checked.unknownAddresses === 1 ? " belongs" : "es belong"} to no active customer and ${checked.unknownAddresses === 1 ? "is" : "are"} skipped. `
              : ""}
            {checked.withoutConsent > 0
              ? `${checked.withoutConsent} customer${checked.withoutConsent === 1 ? " is" : "s are"} left out: no agreement to receive offers. `
              : ""}
            {timing === "later" ? "It goes out at the time you chose." : "It goes out right away."}
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            name="intent"
            value="check"
            variant={checked ? "secondary" : "primary"}
            loading={pending && !checked}
            data-testid="email-check"
          >
            Check who gets it
          </Button>
          {checked && checked.recipients > 0 ? (
            <Button
              type="submit"
              name="intent"
              value="send"
              loading={pending}
              data-testid="email-send"
            >
              {timing === "later" ? "Schedule for" : "Send to"} {checked.recipients}{" "}
              {checked.recipients === 1 ? "customer" : "customers"}
            </Button>
          ) : null}
        </div>
      </Stack>
    </form>
  );
}
