import type { ReactNode } from "react";
import { NoSnippet } from "@/components/seo/NoSnippet";

/**
 * The line under this page's link in a search result is the owner's own, from
 * the page's description. Nothing the page renders — its loading screen
 * included — may be quoted in its place.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return <NoSnippet>{children}</NoSnippet>;
}
