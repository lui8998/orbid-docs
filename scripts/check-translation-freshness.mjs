#!/usr/bin/env node
// Flags translated pages whose English source changed after the translation did.
// English is the baseline: if en/<page> has a newer commit than de/<page>,
// zh-TW/<page> or zh-CN/<page>, that translation is probably out of date.
// Usage: node scripts/check-translation-freshness.mjs [--strict]
// --strict exits 1 when anything is stale (use in CI once the backlog is clear).
// Needs full git history (actions/checkout with fetch-depth: 0).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LOCALES = ["de", "zh-TW", "zh-CN"];
const strict = process.argv.includes("--strict");

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const lastCommit = (file) => {
  const out = git("log", "-1", "--format=%ct", "--", file);
  return out ? Number(out) : null;
};

const docs = JSON.parse(fs.readFileSync(path.join(ROOT, "docs.json"), "utf8"));
const en = docs.navigation.languages.find((l) => l.language === "en");
const pages = [];
const walk = (node) => {
  if (typeof node === "string") pages.push(node);
  else if (Array.isArray(node)) node.forEach(walk);
  else if (node && typeof node === "object") Object.values(node).forEach(walk);
};
walk(en.groups.map((g) => g.pages));

const fileFor = (page) => ["mdx", "md"].map((ext) => `${page}.${ext}`)
  .find((f) => fs.existsSync(path.join(ROOT, f)));

const stale = [];
for (const page of pages) {
  const source = fileFor(page);
  if (!source) continue;
  const sourceTime = lastCommit(source);
  if (!sourceTime) continue;
  for (const locale of LOCALES) {
    const target = fileFor(`${locale}/${page}`);
    if (!target) continue; // missing translations are caught by verify-docs.mjs
    const targetTime = lastCommit(target);
    if (targetTime && targetTime < sourceTime) {
      const days = Math.round((sourceTime - targetTime) / 86400);
      stale.push(`${target} is ${days}d older than ${source}`);
    }
  }
}

if (stale.length) {
  console.log(`${stale.length} translation(s) may be out of date:`);
  for (const line of stale) console.log(`  - ${line}`);
  console.log("Update the translation, or touch it in a commit that says it was checked.");
  process.exit(strict ? 1 : 0);
}
console.log(`✓ translations up to date (${pages.length} English pages × ${LOCALES.length} locales)`);
