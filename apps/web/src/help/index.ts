import { de } from "./content/de";
import { en } from "./content/en";
import { fr } from "./content/fr";
import { nl } from "./content/nl";
import {
  type HelpContext,
  type HelpCopy,
  type HelpLocale,
  articleText,
  visibleArticles,
} from "./model";
import type { HelpSearchDoc } from "./search";

export * from "./model";

export const HELP_COPY: Record<HelpLocale, HelpCopy> = { nl, fr, de, en };

export function helpCopy(locale: HelpLocale): HelpCopy {
  return HELP_COPY[locale];
}

/** The searchable text of every article this shop has, in one language. */
export function helpSearchDocs(locale: HelpLocale, context: HelpContext): HelpSearchDoc[] {
  const copy = helpCopy(locale);
  return visibleArticles(context).map((article) => {
    const text = copy.articles[article.slug];
    return {
      slug: article.slug,
      title: text.title,
      summary: text.summary,
      category: copy.categories[article.category].title,
      keywords: text.keywords,
      body: articleText(text, context),
    };
  });
}
