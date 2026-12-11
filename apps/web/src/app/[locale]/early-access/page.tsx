import { locales } from "@igs/i18n";
import { redirect } from "next/navigation";

interface Props {
  readonly params: Promise<{ locale: string }>;
}

/**
 * Early access is gone: everyone may look around before the shop opens. Links in mails sent before
 * (invitations, field intake) still point here, so they land on the shop's home page.
 */
export default async function EarlyAccessPage({ params }: Props) {
  const asked = (await params).locale;
  redirect(`/${(locales as readonly string[]).includes(asked) ? asked : "nl"}`);
}
