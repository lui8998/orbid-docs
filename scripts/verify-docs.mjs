#!/usr/bin/env node
// Quality gates for the Orbid help center. Exit 1 on any failure.
//   node scripts/verify-docs.mjs
import fs from "node:fs";
import path from "node:path";
import { pages } from "./screenshots.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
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
const exists = (p) => fs.existsSync(path.join(ROOT, p + ".mdx")) || fs.existsSync(path.join(ROOT, p, "index.mdx"));

// 1. navigation ↔ files
const navPages = new Set();
for (const l of docs.navigation.languages) for (const g of l.groups) for (const p of g.pages) {
  navPages.add(p);
  if (!exists(p)) errors.push(`docs.json: nav page missing file: ${p}`);
}

const enPages = pages("").map((f) => path.relative(ROOT, f));
for (const [lang, pre] of Object.entries(LANGS)) {
  for (const rel of enPages) {
    const f = path.join(ROOT, pre, rel);
    if (!fs.existsSync(f)) { err(f, "missing translation"); continue; }
    if (!navPages.has((pre + rel).replace(/\.mdx$/, ""))) err(f, "not in navigation");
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
    // internal links and image src existence
    for (const [, href] of raw.matchAll(/(?:\]\(|href=")(\/[^)"#\s]*)/g)) {
      const p = href.replace(/^\//, "").replace(/\/$/, "");
      if (p.startsWith("images/")) { if (!fs.existsSync(path.join(ROOT, p))) err(f, `missing image ${href}`); continue; }
      if (p && !exists(p)) err(f, `broken link ${href}`);
      if (pre && p && !p.startsWith(pre.replace(/\/$/, ""))) err(f, `link leaves language: ${href}`);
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
        const abs = path.join(ROOT, src.replace(/^\//, ""));
        if (!fs.existsSync(abs)) err(f, `missing screenshot ${src}`);
        else if (src.endsWith(".webp")) {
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
    if (!name.endsWith(".webp")) continue;
    webpCount++;
    const abs = path.join(dir, name);
    const id = name.replace(/\.webp$/, "");
    if (!webpById.has(id)) webpById.set(id, new Set());
    webpById.get(id).add(lang);
    if (!fs.existsSync(abs.replace(/\.webp$/, ".png"))) {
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
