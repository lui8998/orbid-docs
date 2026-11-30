#!/usr/bin/env node
// Quality gates for the Orbid help center. Exit 1 on any failure.
//   node scripts/verify-docs.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SITE = "https://docs.orbidlegal.com";
const LANGS = { en: "", de: "de/", "zh-TW": "zh-TW/", "zh-CN": "zh-CN/" };
const MAX_WEBP_BYTES = 1_500_000; // strict 1.5 MB ceiling for animated WebP loops
const errors = [];
const err = (f, msg) => errors.push(`${path.relative(ROOT, f)}: ${msg}`);

function validateAnimatedWebp(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length > MAX_WEBP_BYTES) return `exceeds 1.5 MB (${(buf.length / 1e6).toFixed(2)} MB)`;
  if (buf.length < 16 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
    return "invalid RIFF/WEBP header";
  }
  let hasAnim = false;
  let anmfCount = 0;
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.toString("ascii", off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (fourcc === "ANIM") hasAnim = true;
    if (fourcc === "ANMF") anmfCount++;
    off += 8 + size + (size % 2);
  }
  if (!hasAnim || anmfCount < 2) return `not a multi-frame animated WebP (ANIM=${hasAnim}, ANMF=${anmfCount})`;
  return null;
}

// Words a non-technical client or lawyer should not meet (outside screenshot comments).
const JARGON = {
  en: /\b(MiB|v[12]|inspected|implementation|deploy(ed|ment)?|feature (flag|switch)|server|backend|frontend|endpoint|API|token|pipeline|resumable|fallback|checksum|integrity|cache|sync(hroni[sz]e)?|status code|best effort|placeholder)\b/i,
  de: /\b(MiB|v[12]|Server|Backend|Frontend|Endpunkt|API|Token|Pipeline|Fallback|Prüfsumme|Feature-Flag|Deployment|Platzhalter)\b/i,
  "zh-TW": /MiB|\bv[12]\b|伺服器|後端|前端|端點|API|權杖|Token|管線|備援|雜湊|功能旗標|佈署|布署|佔位/,
  "zh-CN": /MiB|\bv[12]\b|服务器|后端|前端|端点|API|令牌|Token|管线|兜底|哈希|功能开关|部署|占位/,
};
const MAINLAND_IN_TW = /信息|默认|登录|账号|帐号|软件|视频|质量|文件夹|链接|设置|支持|网络|数据库|服务器|程序/;
const TRAD_IN_CN = /[這個們時與為發說還麼後裡應會將點]/;

const docs = JSON.parse(fs.readFileSync(path.join(ROOT, "docs.json"), "utf8"));
const gitFiles = (...args) => execFileSync("git", ["ls-files", "-z", ...args], { cwd: ROOT, encoding: "utf8" })
  .split("\0").filter(Boolean);
const ignored = new Set(gitFiles("--cached", "--others", "--ignored", "--exclude-from=.mintignore"));
const pageFiles = gitFiles("--cached", "--others", "--exclude-standard", "--", "*.md", "*.mdx")
  .filter((file) => !ignored.has(file) && fs.existsSync(path.join(ROOT, file)));
const slug = (file) => file.replace(/\.mdx?$/, "");
const route = (p) => `/${p}`.replace(/\/index$/, "") || "/";
const localeFor = (file) => Object.entries(LANGS).find(([, prefix]) => prefix && file.startsWith(prefix))?.[0] ?? "en";
const published = new Map(pageFiles.map((file) => [route(slug(file)), file]));
const redirects = new Map((docs.redirects ?? []).map(({ source, destination }) => [source, destination]));

function withoutExamples(source) {
  return source.replace(/\{\/\*[\s\S]*?\*\/\}|<!--[^]*?-->/g, "")
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm, "");
}

const pageAnchors = new Map();
function anchorsFor(file) {
  if (!pageAnchors.has(file)) {
    const source = withoutExamples(fs.readFileSync(path.join(ROOT, file), "utf8"));
    const ids = new Set(["page-title"]);
    for (const [, , id] of source.matchAll(/<[^>]+\s+id\s*=\s*(["'])(.*?)\1[^>]*>/g)) ids.add(id);
    for (const [, heading] of source.matchAll(/^ {0,3}#{1,6}\s+(.+?)(?:\s+#+)?$/gm)) {
      const base = heading.trim().toLowerCase()
        .replace(/[`*?,;:!"'()[\]{}]/g, "")
        .replace(/\s+/g, "-");
      let id = base;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      ids.add(id);
    }
    pageAnchors.set(file, ids);
  }
  return pageAnchors.get(file);
}

function checkLink(f, href, { current = "/", locale, asset = false } = {}) {
  const visited = new Set();
  try {
    let target = new URL(href, SITE + current);
    while (target.origin === SITE) {
      const pathname = path.posix.normalize(decodeURIComponent(target.pathname)).replace(/\/$/, "") || "/";
      if (asset || pathname.startsWith("/images/")) {
        const rel = pathname.slice(1);
        if (ignored.has(rel) || !fs.statSync(path.join(ROOT, rel), { throwIfNoEntry: false })?.isFile()) {
          err(f, `missing or excluded asset ${href}`);
        }
        return;
      }
      const destination = redirects.get(pathname);
      if (destination) {
        if (visited.has(pathname)) { err(f, `circular redirect ${href}`); return; }
        visited.add(pathname);
        const hash = target.hash;
        target = new URL(destination, target);
        if (!destination.includes("#")) target.hash = hash;
        continue;
      }
      const file = published.get(pathname.replace(/\.md$/, ""));
      if (!file) { err(f, `broken link ${href} (page missing or excluded)`); return; }
      if (locale && localeFor(file) !== locale) err(f, `link leaves language: ${href}`);
      if (target.hash && !anchorsFor(file).has(decodeURIComponent(target.hash.slice(1)))) err(f, `broken anchor ${href}`);
      return;
    }
  } catch (error) {
    if (!(error instanceof URIError || error instanceof TypeError)) throw error;
    err(f, `invalid URL ${href}`);
  }
}

// 1. navigation ↔ files
const config = path.join(ROOT, "docs.json");
const navPages = new Set();
for (const lang of docs.navigation.languages) {
  for (const group of lang.groups) for (const p of group.pages) {
    if (navPages.has(route(p))) err(config, `duplicate navigation page ${p}`);
    navPages.add(route(p));
    if (!published.has(route(p))) err(config, `nav page missing or excluded: ${p}`);
  }
  const links = [
    lang.navbar?.primary,
    ...(lang.navbar?.links ?? []),
    ...(lang.footer?.links?.flatMap((column) => column.items) ?? []),
  ];
  for (const link of links) if (link?.href) checkLink(config, link.href);
}
for (const { source } of docs.redirects ?? []) {
  // Parameterized redirects are validated by Mintlify.
  if (!/[:*]/.test(source)) checkLink(config, source);
}
if (docs.logo?.href) checkLink(config, docs.logo.href);
const logos = typeof docs.logo === "string" ? [docs.logo] : [docs.logo?.light, docs.logo?.dark];
for (const asset of [docs.favicon, ...logos]) {
  if (asset) checkLink(config, asset, { asset: true });
}

const enPages = pageFiles.filter((file) => localeFor(file) === "en");
for (const file of pageFiles) {
  if (!navPages.has(route(slug(file)))) err(path.join(ROOT, file), "not in navigation");
  const prefix = LANGS[localeFor(file)];
  if (prefix && !published.has(route(slug(file.slice(prefix.length))))) err(path.join(ROOT, file), "missing English counterpart");
}
for (const [lang, pre] of Object.entries(LANGS)) {
  for (const rel of enPages) {
    const current = route(pre + slug(rel));
    const file = published.get(current);
    const f = path.join(ROOT, file ?? pre + rel);
    if (!file) { err(f, "missing or excluded translation"); continue; }
    const raw = fs.readFileSync(f, "utf8");
    const fm = raw.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) { err(f, "no frontmatter"); continue; }
    const get = (k) => (fm[1].match(new RegExp(`^${k}: "(.*)"`, "m")) || [])[1];
    const title = get("title"), desc = get("description");
    if (!title) err(f, "no title");
    if (!desc) err(f, "no description");
    if (!/^icon: /m.test(fm[1])) err(f, "no icon");
    const cjk = lang.startsWith("zh");
    if (desc && (cjk ? desc.length > 90 || desc.length < 40 : desc.length > 165 || desc.length < 90)) err(f, `description length ${desc.length}`);
    if (title && title.length > (cjk ? 26 : 60)) err(f, `title too long (${title.length})`);

    const body = raw.slice(fm[0].length).split("\n").filter((l) => !l.trim().startsWith("{/* screenshot:")).join("\n");
    const m = body.match(JARGON[lang]);
    if (m) err(f, `technical term "${m[0]}"`);
    if (lang === "zh-TW") { const x = body.match(MAINLAND_IN_TW); if (x) err(f, `Mainland term "${x[0]}"`); }
    if (lang === "zh-CN") { const x = body.match(TRAD_IN_CN); if (x) err(f, `Traditional char "${x[0]}"`); }
    if (lang !== "en") {
      // untranslated English prose: a line with 4+ common English function words outside bold labels/code
      for (const line of body.split("\n")) {
        const clean = line.replace(/\*\*[^*]+\*\*|`[^`]+`|\([^)]*\)|<[^>]+>|https?:\S+/g, " ");
        const en = (clean.match(/\b(the|and|you|your|to|of|is|are|for|with|this|that|can|when|if|it)\b/g) || []).length;
        if (en >= 4) { err(f, `untranslated? "${line.trim().slice(0, 70)}"`); break; }
      }
    }
    // Check Markdown destinations and literal MDX href/src values outside examples.
    const base = slug(file).endsWith("/index") ? `${current}/` : current;
    const content = withoutExamples(body).replace(/`[^`\n]*`/g, "");
    for (const [, image, href] of content.matchAll(/(!?)\[[^\]\n]*\]\(\s*<?([^\s)>]+)>?/g)) {
      checkLink(f, href, { current: base, locale: lang, asset: image === "!" });
    }
    for (const [tag] of content.matchAll(/<[A-Za-z][^>]*>/g)) {
      for (const [, attr, , href] of tag.matchAll(/\s(href|src)\s*=\s*(["'])(.*?)\2/g)) {
        checkLink(f, href, { current: base, locale: lang, asset: attr === "src" });
      }
    }
    for (const fmMatch of raw.matchAll(/<Frame(?:\s+caption="([^"]*)")?>([\s\S]*?)<\/Frame>/g)) {
      const [, caption = "", inner] = fmMatch;
      const imgs = [...inner.matchAll(/<img\s+([^>]*?)\/>/g)].map((im) => {
        const attrs = im[1];
        const attr = (k) => (attrs.match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1] || "";
        return { src: attr("src"), alt: attr("alt"), width: attr("width"), height: attr("height") };
      });
      if (imgs.length === 0) { err(f, `<Frame> has no <img>`); continue; }
      if (imgs.length !== 1 && imgs.length !== 2) { err(f, `<Frame> has unexpected ${imgs.length} <img> tags`); continue; }
      if (imgs.length === 2) {
        if (!inner.includes('className="orbid-motion-anim"') || !inner.includes('className="orbid-motion-static"')) {
          err(f, `dual-image <Frame> missing orbid-motion-anim / orbid-motion-static wrappers`);
        }
        const [animImg, staticImg] = imgs;
        if (!animImg.src.endsWith(".webp") || !staticImg.src.endsWith(".png")) {
          err(f, `animated <Frame> must pair .webp with .png fallback (${animImg.src} / ${staticImg.src})`);
        } else if (animImg.src.replace(/\.webp$/, "") !== staticImg.src.replace(/\.png$/, "")) {
          err(f, `animated <Frame> .webp/.png base path mismatch (${animImg.src} vs ${staticImg.src})`);
        }
      }
      for (const { src, alt, width, height } of imgs) {
        if (!src.startsWith("/images/")) { err(f, `invalid img src "${src}"`); continue; }
        const relative = src.slice(1);
        const abs = path.join(ROOT, relative);
        if (src.endsWith(".webp") && !ignored.has(relative) && fs.existsSync(abs)) {
          const wErr = validateAnimatedWebp(abs);
          if (wErr) err(f, `invalid animated WebP ${src}: ${wErr}`);
        }
        if (!alt || alt.length < (cjk ? 15 : 25)) err(f, `alt too short on ${src}`);
        if (/\.(png|webp)\b/i.test(alt)) err(f, `raw image filename in alt on ${src}`);
        if (!/Orbid/i.test(alt)) err(f, `missing "Orbid" entity in alt on ${src}`);
        if (!caption.trim()) err(f, `missing <Frame caption> on ${src}`);
        if (caption.trim() === alt.trim()) err(f, `caption duplicates alt on ${src}`);
        if (!width || !height) err(f, `missing explicit width/height on ${src}`);
      }
    }
    if (/<h1[\s>]/i.test(body)) {
      err(f, `duplicate <h1> in MDX body (Mintlify renders frontmatter title as <h1>)`);
    }
    // balanced common components
    for (const c of ["Steps", "Step", "CardGroup", "Columns", "AccordionGroup", "Accordion", "Tabs", "Tab", "Frame", "Note", "Tip", "Warning", "Info", "div"]) {
      const open = (raw.match(new RegExp(`<${c}[\\s>]`, "g")) || []).length;
      const close = (raw.match(new RegExp(`</${c}>`, "g")) || []).length;
      if (open !== close) err(f, `<${c}> open ${open} / close ${close}`);
    }
    // Mintlify <Steps> drops non-<Step> direct children (e.g. <Frame> placed between </Step> and <Step>)
    let inSteps = false, inStep = false;
    raw.split("\n").forEach((line, idx) => {
      const s = line.trim();
      if (s.startsWith("<Steps")) inSteps = true;
      else if (s.startsWith("</Steps>")) inSteps = false;
      else if (s.startsWith("<Step ") || s === "<Step>") inStep = true;
      else if (s.startsWith("</Step>")) inStep = false;
      else if (inSteps && !inStep && (s.startsWith("{/* screenshot:") || s.startsWith("<Frame"))) {
        err(f, `line ${idx + 1}: screenshot/<Frame> directly inside <Steps> outside <Step> (dropped by Mintlify)`);
      }
    });
  }
}

// Audit all on-disk animated .webp assets under images/screenshots/{en,de,zh-TW,zh-CN}/
let webpCount = 0;
const webpById = new Map();
for (const lang of Object.keys(LANGS)) {
  const dir = path.join(ROOT, "images/screenshots", lang);
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    if (!name.endsWith(".webp") || ignored.has(path.relative(ROOT, abs))) continue;
    webpCount++;
    const id = name.replace(/\.webp$/, "");
    if (!webpById.has(id)) webpById.set(id, new Set());
    webpById.get(id).add(lang);
    const fallback = abs.replace(/\.webp$/, ".png");
    if (ignored.has(path.relative(ROOT, fallback)) || !fs.existsSync(fallback)) {
      err(abs, "missing companion static .png fallback");
    }
    const wErr = validateAnimatedWebp(abs);
    if (wErr) err(abs, wErr);
  }
}
for (const [id, langs] of webpById.entries()) {
  const missing = Object.keys(LANGS).filter((l) => !langs.has(l));
  if (missing.length) errors.push(`images/screenshots/*/${id}.webp: missing locales ${missing.join(", ")}`);
}

if (errors.length) {
  console.log(errors.join("\n"));
  console.log(`\n✗ ${errors.length} problem(s)`);
  process.exit(1);
}
console.log(`✓ docs gates passed (${enPages.length} pages × ${Object.keys(LANGS).length} languages, ${webpCount} animated WebP verified)`);
