import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/lib/i18n/locales";
import { resolveStrings } from "@/lib/i18n/resolve";
import { homeStructuredData, INDEXED_PATHS, robotsFor, sitemapFor } from "@/lib/seo/site";

/**
 * How the site reads in a search result (2026-11-06, the owner: "the website
 * doesn't show the logo on the web ... and the header beneath the clickable
 * link — could we have a different text there that reflects the homepage?").
 */
const SITE = "https://www.hrajfotbal.com";

describe("the home page's structured data", () => {
  it("names the site and its logo, so a result can carry both", () => {
    // Act
    const graph = homeStructuredData(SITE)["@graph"];

    // Assert
    expect(graph).toContainEqual(
      expect.objectContaining({ "@type": "WebSite", name: "Hraj Fotbal", url: `${SITE}/` }),
    );
    expect(graph).toContainEqual(
      expect.objectContaining({
        "@type": "Organization",
        name: "Hraj Fotbal",
        url: `${SITE}/`,
        logo: `${SITE}/icons/icon-512.png`,
      }),
    );
  });
});

describe("robots.txt", () => {
  it("lets crawlers in, keeps them out of admin and the API, and points at the sitemap", () => {
    const robots = robotsFor(SITE);

    expect(robots.rules).toEqual(
      expect.objectContaining({ userAgent: "*", allow: "/", disallow: expect.arrayContaining(["/admin", "/api"]) }),
    );
    expect(robots.sitemap).toBe(`${SITE}/sitemap.xml`);
  });

  it("lets crawlers fetch the noindex pages the tab bar links, so they can read the noindex", () => {
    // Act
    const rules = robotsFor(SITE).rules;
    const disallow = Array.isArray(rules) ? rules.flatMap((rule) => rule.disallow ?? []) : rules.disallow;

    // Assert
    expect(disallow).not.toContain("/account");
    expect(disallow).not.toContain("/my-games");
  });
});

describe("the sitemap", () => {
  it("lists the home page, Nadcházející zápasy, Přihlášení and Game Pass — and nothing else", () => {
    // Act
    const urls = sitemapFor(SITE).map((entry) => entry.url);

    // Assert
    expect(urls).toEqual([`${SITE}/`, `${SITE}/games`, `${SITE}/login`, `${SITE}/pass`]);
  });
});

/**
 * ONLY FOUR PAGES MAY BE A SEARCH RESULT (2026-12-01, the owner: "the main
 * site, under which will be Přihlášení, Nadcházející zápasy and Game Pass. Not
 * the rest."). The round before noindexed pages one by one and missed the game
 * pages, which were then the sub-links ("SC Koráb"). Now the root layout says
 * noindex for everyone, and a page is listed only by calling `searchListing()`
 * with its own path — so this walks every page rather than a list of them.
 */
const APP = path.join(process.cwd(), "app");

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return pageFiles(full);
    return name === "page.tsx" ? [full] : [];
  });
}

function routeOf(file: string): string {
  const segments = path
    .relative(APP, path.dirname(file))
    .split(path.sep)
    .filter((segment) => segment !== "" && !/^\(.*\)$/.test(segment));
  return `/${segments.join("/")}`;
}

describe("what a search engine may list", () => {
  const pages = pageFiles(APP).map((file) => ({ route: routeOf(file), source: readFileSync(file, "utf8") }));

  it("is noindex by default, set once in the root layout", () => {
    // Act
    const layout = readFileSync(path.join(APP, "layout.tsx"), "utf8");

    // Assert
    expect(layout).toMatch(/robots: NOT_INDEXED/);
  });

  it("opts in exactly the four pages, each under its own address", () => {
    // Act
    const listed = pages
      .filter((page) => /\bsearchListing\(/.test(page.source))
      .map((page) => ({ route: page.route, argument: page.source.match(/searchListing\("([^"]*)"\)/)?.[1] }));

    // Assert
    expect(listed.map((page) => page.route).sort()).toEqual([...INDEXED_PATHS].sort());
    for (const page of listed) expect(page.argument).toBe(page.route);
  });

  it("is never widened by a page writing its own index: true", () => {
    // Act
    const widened = pages.filter((page) => /index:\s*true/.test(page.source)).map((page) => page.route);

    // Assert
    expect(widened).toEqual([]);
  });
});

/**
 * The result's sub-links (2026-11-06, the owner): "Herní permanentka" reads
 * "Game Pass", and each of the three carries its own line.
 */
describe("the sub-links' titles and lines", () => {
  it("name the pass Game Pass in Czech", () => {
    // Act
    const { meta } = resolveStrings("cs");

    // Assert
    expect(meta.passTitle).toBe("Game Pass");
  });

  /*
   * FULL LINES (the owner, 2026-12-10: "let's make the google descriptions
   * longer then, as you proposed before. I even like how they were written").
   * A line of 100–160 characters is what Google shows as written; the short
   * labels of rows 428 and 481 were replaced by text Google built itself.
   */
  it.each(["en", "cs", "ru", "uk"] as const)("each sub-link line is long enough to be shown as written (%s)", (locale) => {
    // Act
    const { meta } = resolveStrings(locale);

    // Assert
    for (const line of [meta.passDescription, meta.gamesDescription, meta.loginDescription]) {
      expect(line.length).toBeGreaterThanOrEqual(100);
      expect(line.length).toBeLessThanOrEqual(160);
    }
  });
});

describe("the description under the result's link", () => {
  it.each(LOCALES)("fits a result in %s — long enough to say something, short enough not to be cut", (locale) => {
    const { description } = resolveStrings(locale).meta;

    expect(description.length).toBeGreaterThanOrEqual(110);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("says where and when — Prague, anytime — in Czech, the language search reads", () => {
    const { description } = resolveStrings("cs").meta;

    expect(description).toMatch(/Praze/);
    expect(description).toMatch(/kdykoli/i);
  });
});

describe("favicon.ico", () => {
  it("exists, with 16, 32 and 48 pixel images — 48 is the size search results ask for", () => {
    // Arrange
    const ico = readFileSync("app/favicon.ico");

    // Act — ICONDIR, then one 16-byte ICONDIRENTRY per image.
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256);
    const firstImage = ico.readUInt32LE(6 + 12);

    // Assert
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(sizes).toEqual([16, 32, 48]);
    expect(ico.subarray(firstImage, firstImage + 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  });
});

/**
 * THE ONLY TEXT GOOGLE MAY SHOW UNDER A SUB-LINK IS THE OWNER'S LINE
 * (2026-12-10, "google is still showing wrong text under the sublinks").
 *
 * His lines are short, and Google builds its own from a page's text when a
 * description is that short. `data-nosnippet` takes text out of that pool —
 * but Google honours it ONLY on `div`, `span` and `section`, and round 43 put
 * it on `<header>`, where it does nothing. So: the three sub-link routes wrap
 * everything they render in `NoSnippet`, the chrome around them is wrapped in
 * the root layout, and the marker may never sit on any other element again.
 */
describe("what Google may quote under a sub-link", () => {
  const read = (file: string) => readFileSync(file, "utf8");

  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) return name === "__tests__" ? [] : sources(file);
      return file.endsWith(".tsx") ? [file] : [];
    });

  it("puts the marker only on elements Google reads it from", () => {
    // Act
    const misplaced = [...sources("app"), ...sources("components")].flatMap((file) =>
      [...read(file).matchAll(/<([A-Za-z][\w.]*)(?=[\s>])[^<]*?\bdata-nosnippet\b/g)]
        .map((match) => match[1])
        .filter((tag) => !["div", "span", "section"].includes(tag ?? ""))
        .map((tag) => `${file}: <${tag}>`),
    );

    // Assert
    expect(misplaced).toEqual([]);
  });

  it.each(["games", "login", "pass"])("leaves nothing on /%s but the owner's line", (route) => {
    // Act
    const layout = read(`app/${route}/layout.tsx`);

    // Assert
    expect(layout).toMatch(/<NoSnippet>\{children\}<\/NoSnippet>/);
  });

  it("keeps the header, the footer and the tab bar out of every page's snippet", () => {
    // Act
    const layout = read("app/layout.tsx");

    // Assert
    for (const chrome of ["<Header", "<Footer />", "<NavPill />"]) {
      expect(layout).toMatch(new RegExp(`<NoSnippet>\\s*(\\{/\\*[\\s\\S]*?\\*/\\}\\s*)*${chrome}`));
    }
  });
});
