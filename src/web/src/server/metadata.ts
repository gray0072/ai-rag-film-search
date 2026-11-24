import type { Metadata } from "next";

/**
 * Pages that must not be in a search index but whose links may be followed (spec 11 §2, §5): search, the catalog
 * with filters or a sort, and the app pages. `nofollow` is not used.
 */
export const noindex: Metadata = { robots: { index: false, follow: true } };
