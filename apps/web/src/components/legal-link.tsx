import type { LegalDocument } from "@igs/config";
import type { ContentLocale } from "@igs/module-catalog";
import { Link } from "@igs/ui";
import type { ReactNode } from "react";

interface Props {
  readonly locale: ContentLocale;
  readonly document: LegalDocument;
  readonly children: ReactNode;
}

/** A legal text linked from inside a form: in a new tab, so what was typed is not lost. */
export function LegalLink({ locale, document, children }: Props) {
  return (
    <Link href={`/${locale}/legal/${document}`} target="_blank" rel="noopener">
      {children}
    </Link>
  );
}
