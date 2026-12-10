import type { ReactNode } from "react";

/**
 * Text a search engine may never quote in a result.
 *
 * A `div`, and it has to be: Google reads `data-nosnippet` only from `div`,
 * `span` and `section`. On `<header>`, `<main>`, `<footer>` or `<nav>` it is
 * ignored without a word — which is how the header kept feeding the lines
 * under the sub-links after round 43 marked it.
 *
 * `contents` removes the box, so wrapping something changes nothing about how
 * it is laid out, stacked or positioned.
 */
export function NoSnippet({ children }: { children: ReactNode }) {
  return (
    <div data-nosnippet="" className="contents">
      {children}
    </div>
  );
}
