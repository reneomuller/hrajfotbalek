// Pushes the generated sign-in email templates to the HOSTED Supabase project's
// auth settings, so nobody has to paste them into the dashboard by hand.
//
//   SUPABASE_ACCESS_TOKEN=… node scripts/push-auth-templates.mjs --check
//   SUPABASE_ACCESS_TOKEN=… node scripts/push-auth-templates.mjs --push
//
// `--check` only reads: it says, per template, whether the live subject and
// body already equal the files in docs/auth-email-templates/. `--push` writes
// the ones that differ, then reads everything back and refuses to report
// success unless the live text equals the file byte for byte.
//
// The token is a Supabase personal access token (the one `npx supabase login`
// stores, or one from supabase.com/dashboard/account/tokens). It is read from
// the environment only — never from a file, never printed.
//
// WHY THE MANAGEMENT API AND NOT `supabase config push`: that command pushes
// the WHOLE of supabase/config.toml, whose site_url, redirect list and ports
// describe the LOCAL stack. Sending it to production would move the Site URL
// to localhost — the "players end up on the wrong site" failure of 2026-10-28.
// This touches four fields and nothing else.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_REF = "uoafsdiitierqnbrette";
const API = `https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`;

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, "..", "docs", "auth-email-templates");

// Repo file stem → the auth-config field names (subject, body).
const TEMPLATES = [
  { stem: "magic_link", subject: "mailer_subjects_magic_link", body: "mailer_templates_magic_link_content" },
  { stem: "confirm_signup", subject: "mailer_subjects_confirmation", body: "mailer_templates_confirmation_content" },
  { stem: "email_change", subject: "mailer_subjects_email_change", body: "mailer_templates_email_change_content" },
];

const mode = process.argv.includes("--push") ? "push" : process.argv.includes("--check") ? "check" : null;
if (!mode) {
  console.error("usage: SUPABASE_ACCESS_TOKEN=… node scripts/push-auth-templates.mjs --check | --push");
  process.exit(2);
}
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("SUPABASE_ACCESS_TOKEN is not set. Supply it on the command line, e.g.");
  console.error('  SUPABASE_ACCESS_TOKEN="$(security find-generic-password -s "Supabase CLI" -w)" node scripts/push-auth-templates.mjs --check');
  process.exit(2);
}

const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

async function readConfig() {
  const res = await fetch(API, { headers });
  if (!res.ok) throw new Error(`GET config: ${res.status} ${await res.text()}`);
  return res.json();
}

function wanted() {
  return TEMPLATES.map((t) => ({
    ...t,
    subjectText: readFileSync(path.join(dir, `${t.stem}.subject.txt`), "utf8").trim(),
    bodyText: readFileSync(path.join(dir, `${t.stem}.html`), "utf8"),
  }));
}

function compare(live, files) {
  return files.map((t) => {
    const liveSubject = (live[t.subject] ?? "").trim();
    const liveBody = live[t.body] ?? "";
    return {
      stem: t.stem,
      subjectSame: liveSubject === t.subjectText,
      bodySame: liveBody === t.bodyText,
      liveBodyLength: liveBody.length,
      fileBodyLength: t.bodyText.length,
      t,
    };
  });
}

function report(rows) {
  for (const r of rows) {
    const state = r.subjectSame && r.bodySame ? "current" : "DIFFERS";
    console.log(
      `${r.stem.padEnd(16)} ${state.padEnd(8)} subject ${r.subjectSame ? "same" : "differs"}, body ${
        r.bodySame ? "same" : `differs (live ${r.liveBodyLength} chars, file ${r.fileBodyLength})`
      }`,
    );
  }
}

const files = wanted();
let liveBefore;
try {
  liveBefore = await readConfig();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error("Could not read the project's auth settings — is the token valid?");
  process.exit(1);
}
const before = compare(liveBefore, files);
console.log(`Live templates on ${PROJECT_REF}, before:`);
report(before);

if (mode === "check") process.exit(before.every((r) => r.subjectSame && r.bodySame) ? 0 : 1);

const patch = {};
for (const r of before) {
  if (!r.subjectSame) patch[r.t.subject] = r.t.subjectText;
  if (!r.bodySame) patch[r.t.body] = r.t.bodyText;
}
if (Object.keys(patch).length === 0) {
  console.log("Nothing to push: every template is already current.");
  process.exit(0);
}

console.log(`\nPushing ${Object.keys(patch).length} field(s): ${Object.keys(patch).join(", ")}`);
const res = await fetch(API, { method: "PATCH", headers, body: JSON.stringify(patch) });
if (!res.ok) {
  console.error(`PATCH config: ${res.status} ${await res.text()}`);
  process.exit(1);
}

const after = compare(await readConfig(), files);
console.log("\nRead back, after:");
report(after);
if (!after.every((r) => r.subjectSame && r.bodySame)) {
  console.error("\nFAILED: the live text does not equal the files after the push.");
  process.exit(1);
}
console.log("\nVERIFIED: every live template equals its file.");
