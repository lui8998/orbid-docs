#!/usr/bin/env node
// Screenshot slots for the Orbid help center.
//   node scripts/screenshots.mjs guide  -> regenerate docs/screenshots/GUIDE.md from the slots in the pages
//   node scripts/screenshots.mjs apply  -> insert or sync a <Frame> under each slot whose image exists (slot stays as a comment)
//
// Slot format (one line, invisible on the site):
//   {/* screenshot: <id> | <what to show> | role=<client|lawyer|admin> | url=<app path> */}
//   {/* screenshot: <id> | <contextual alt> | role=<client|lawyer|admin> | url=<app path> | reuse=true */}
// Image path: images/screenshots/<lang>/<id>.png   (lang = en | de | zh-TW | zh-CN)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LANGS = { en: "", de: "de/", "zh-TW": "zh-TW/", "zh-CN": "zh-CN/" };
const SECTIONS = ["index.mdx", "getting-started", "clients", "law-firms", "admin", "help"];
const SLOT = /^\{\/\* screenshot: ([a-z0-9-]+) \| (.+?) \| role=(\w+)(?: \| url=(\S+))?(?: \| (reuse=true))? \*\/\}$/;

// Concise reader-facing <Frame caption="..."> per canonical slot and locale
// (complements the richer, accessible screen-reader/SEO <img alt="...">).
const CAPTIONS = {
  "intake-sign-in": {
    en: "Client sign-in with email verification code and SSO options",
    de: "Mandanten-Anmeldung mit E-Mail-Einmalcode und SSO-Optionen",
    "zh-TW": "客戶以電子郵件驗證碼或單一登入進入系統",
    "zh-CN": "客户通过邮箱验证码或单点登录进入系统",
  },
  "intake-new-matter-entry": {
    en: "Start a new matter or resume an unfinished draft",
    de: "Neues Mandat starten oder unvollständigen Entwurf fortsetzen",
    "zh-TW": "開始新案件或繼續填寫未完成的事項",
    "zh-CN": "开始新委托或继续填写未完成的事项",
  },
  "intake-select-service": {
    en: "Choose a matter type card and review typical deliverables",
    de: "Art des Anliegens wählen und typische Ergebnisse prüfen",
    "zh-TW": "選擇業務類型卡片並檢視常見交付成果",
    "zh-CN": "选择业务类型卡片并查看常见交付成果",
  },
  "intake-describe-questions": {
    en: "Answer guided intake questions alongside the live key-points summary",
    de: "Geführte Fragen beantworten neben der strukturierten Eckpunkte-Übersicht",
    "zh-TW": "逐題回答引導式提問並即時整理案件重點",
    "zh-CN": "逐题回答引导式提问并实时整理案件要点",
  },
  "intake-review-details": {
    en: "Verify contact and company details before uploading identity documents",
    de: "Kontakt- und Unternehmensdaten vor den Ausweisunterlagen prüfen",
    "zh-TW": "核對聯絡人與公司資料後前往上傳身分文件",
    "zh-CN": "核对联系人和公司信息后进入身份证明上传",
  },
  "intake-verify-upload": {
    en: "Upload required identity documents on the Verify checklist",
    de: "Erforderliche Ausweisunterlagen in der Prüf-Checkliste hochladen",
    "zh-TW": "在驗證清單中逐項上傳必填的身分證明文件",
    "zh-CN": "在核验清单中逐项上传必填的身份证明文件",
  },
  "intake-verify-sign-submit": {
    en: "Confirm consent, type your signatory name and lock the submission",
    de: "Einwilligung bestätigen, Namen eingeben und Einreichung sperren",
    "zh-TW": "勾選同意聲明、輸入簽署人姓名並提交鎖定",
    "zh-CN": "勾选授权声明、填写签署人姓名并提交锁定",
  },
  "client-home-progress": {
    en: "Track matter progress across intake, lawyer review, payment and delivery",
    de: "Mandatsfortschritt über Aufnahme, Prüfung, Zahlung und Übergabe verfolgen",
    "zh-TW": "透過進度列追蹤收件、律師審核、付款與交付狀態",
    "zh-CN": "通过进度条跟踪收件、律师审核、付款与交付状态",
  },
  "client-matter-list-needs-you": {
    en: "Matters grouped by Needs you, In progress and Delivered",
    de: "Mandate gruppiert nach Aktion nötig, In Bearbeitung und Übergeben",
    "zh-TW": "依需要您處理、進行中與已交付分類顯示案件",
    "zh-CN": "按需要您处理、进行中和已交付分组查看案件",
  },
  "client-message-recipient": {
    en: "Switch message recipients between your lawyer and XiaoOu",
    de: "Nachrichtenempfänger zwischen Anwalt und XiaoOu wechseln",
    "zh-TW": "在律師與小歐之間切換訊息收件對象",
    "zh-CN": "在律师与小欧之间切换消息收件对象",
  },
  "client-requested-documents": {
    en: "Respond to lawyer requests for updated or additional documents",
    de: "Auf Anfragen der Kanzlei nach zusätzlichen Unterlagen antworten",
    "zh-TW": "查看律師的補件說明並上傳指定檔案",
    "zh-CN": "查看律师的补件说明并上传所需文件",
  },
  "client-quote-confirm": {
    en: "Review fixed-price quote line items, tax treatment and validity date",
    de: "Festpreisangebot mit Positionen, Steuerhinweis und Gültigkeit prüfen",
    "zh-TW": "確認固定報價明細、稅務處理與有效期限",
    "zh-CN": "核对固定报价明细、税务处理和有效期限",
  },
  "client-payment-options": {
    en: "Choose card payment or bank transfer with your matter reference",
    de: "Kartenzahlung oder Banküberweisung mit Mandatsreferenz wählen",
    "zh-TW": "選擇信用卡或銀行匯款並查看付款參考編號",
    "zh-CN": "选择银行卡或银行转账并查看付款备注编号",
  },
  "client-delivery-files": {
    en: "Download delivered files and confirm receipt in your workspace",
    de: "Übergebene Dateien herunterladen und Empfang im Arbeitsbereich bestätigen",
    "zh-TW": "下載事務所交付的檔案並於下方確認簽收",
    "zh-CN": "下载律所交付的文件并在下方确认签收",
  },
  "client-receipt-confirmed-invoice": {
    en: "Download your invoice after confirming delivery receipt",
    de: "Rechnung nach der Empfangsbestätigung herunterladen",
    "zh-TW": "完成簽收確認後下載案件發票",
    "zh-CN": "完成签收确认后下载案件发票",
  },
  "client-declined-edit": {
    en: "Read the lawyer's decline reason and reopen the matter to edit",
    de: "Ablehnungsgrund lesen und Mandat zur Überarbeitung öffnen",
    "zh-TW": "閱讀律師婉拒原因並點選編輯後重新送出",
    "zh-CN": "查看律师拒绝原因并点击修改后重新提交",
  },
  "client-resubmit-form": {
    en: "Update your files, sign and resubmit the revised matter",
    de: "Unterlagen ergänzen, unterschreiben und Mandat erneut einreichen",
    "zh-TW": "補齊必要檔案並簽名後重新送交律師審核",
    "zh-CN": "补齐所需文件并签名后重新提交给律师审核",
  },
  "counsel-engagements-list": {
    en: "Engagement review queue with client summary open side by side",
    de: "Mandatsprüfung mit geöffneter Mandantenzusammenfassung",
    "zh-TW": "委任審核清單與右側客戶案件摘要",
    "zh-CN": "委托审核列表与右侧客户案情摘要",
  },
  "counsel-kyc-check": {
    en: "Mark each required identity check Pass or Fail and save the decision",
    de: "Jeden Identitätspunkt als bestanden oder nicht bestanden bewerten",
    "zh-TW": "逐項審核身分證明文件並標記通過或未通過",
    "zh-CN": "逐项核验身份证明文件并标记通过或未通过",
  },
  "counsel-decline-modal": {
    en: "Decline a matter with a client-visible reason and optional internal note",
    de: "Mandat mit Begründung für den Mandanten und interner Notiz ablehnen",
    "zh-TW": "填寫給客戶的婉拒理由與僅限內部可見的備註",
    "zh-CN": "填写给客户的拒绝理由及仅内部可见的备注",
  },
  "counsel-quote-editor": {
    en: "Draft a fixed-price quote with currency, tax treatment and validity",
    de: "Festpreisangebot mit Währung, Steuerbehandlung und Laufzeit erstellen",
    "zh-TW": "建立固定價格報價並設定幣別、稅務與有效天數",
    "zh-CN": "创建固定价格报价并设置币种、税务与有效天数",
  },
  "counsel-open-workbench-entry": {
    en: "Open the matter workbench from a paid matter in Engagement review",
    de: "Mandats-Arbeitsbereich für ein bezahltes Mandat öffnen",
    "zh-TW": "從委任審核的已付款案件進入案件工作台",
    "zh-CN": "从委托审核的已付款案件进入案件工作台",
  },
  "counsel-matter-workbench": {
    en: "Three-pane matter workbench: matters list, document viewer and review panel",
    de: "Dreispaltiger Arbeitsbereich: Mandatsliste, Dokument und Prüfpanel",
    "zh-TW": "三欄式案件工作台：案件清單、文件檢視與審閱發現",
    "zh-CN": "三栏式案件工作台：案件列表、文书视图与审阅发现",
  },
  "counsel-review-finding-detail": {
    en: "Inspect a high-risk finding with quoted clause and suggested revision",
    de: "Hochrisiko-Befund mit Klauselzitat und Änderungsvorschlag prüfen",
    "zh-TW": "檢視高風險審閱發現、原始條款引文與建議修訂",
    "zh-CN": "查看高风险审阅发现、原始条款引文与建议修订",
  },
  "counsel-version-switcher": {
    en: "Check document version indicators and fork a working copy to edit",
    de: "Dokumentfassung prüfen und Arbeitskopie zum Bearbeiten anlegen",
    "zh-TW": "辨識原件標示並複製工作稿進行編輯",
    "zh-CN": "识别原件标识并复制工作稿进行编辑",
  },
  "counsel-delivery-comments": {
    en: "Choose comment handling and client vs lawyer version in the export menu",
    de: "Kommentarbehandlung und Mandanten- oder Anwaltsfassung beim Export wählen",
    "zh-TW": "在匯出選單設定註解保留方式與客戶版或律師版",
    "zh-CN": "在导出菜单选择批注保留方式及客户版或律师版",
  },
  "counsel-confirm-delivery": {
    en: "Approve all deliverables and confirm high-risk review alerts before release",
    de: "Alle Ergebnisse freigeben und Hochrisiko-Warnung vor Übergabe bestätigen",
    "zh-TW": "批准交付全部檔案並在釋出前確認高風險提醒",
    "zh-CN": "批准交付全部文件并在发送前确认高风险提示",
  },
  "library-upload-dialog": {
    en: "Upload firm files or folders and choose whether to keep original files",
    de: "Kanzleidokumente oder Ordner hochladen und Originalaufbewahrung wählen",
    "zh-TW": "上傳事務所檔案或資料夾並決定是否保留原件",
    "zh-CN": "上传律所文件或文件夹并决定是否保留原件",
  },
  "library-document-list": {
    en: "Track contract library processing statuses from Queued to Ready",
    de: "Verarbeitungsstatus in der Vertragsbibliothek bis Bereit verfolgen",
    "zh-TW": "追蹤合約知識庫檔案從排隊中到就緒的處理狀態",
    "zh-CN": "跟踪合同知识库文件从排队中到就绪的处理状态",
  },
  "library-clause-search": {
    en: "Search firm precedents across languages and filter by clause type",
    de: "Kanzleimuster sprachübergreifend suchen und nach Klauselart filtern",
    "zh-TW": "跨語言檢索事務所範本並依條款類型篩選結果",
    "zh-CN": "跨语种检索本所范本并按条款类型筛选结果",
  },
  "library-retention-policy": {
    en: "Configure document retention periods and preview scheduled deletions",
    de: "Aufbewahrungsdauer festlegen und geplante Löschungen vorab prüfen",
    "zh-TW": "設定文件保存期限並預覽將刪除的份數",
    "zh-CN": "设置文件保存期限并预览将删除的份数",
  },
  "settings-team-invite": {
    en: "Invite up to 50 members at once and assign Member or Admin roles",
    de: "Bis zu 50 Personen gleichzeitig einladen und Rollen festlegen",
    "zh-TW": "一次邀請最多 50 位成員並指派一般成員或管理員角色",
    "zh-CN": "一次邀请最多 50 位成员并分配普通成员或管理员角色",
  },
  "settings-matter-access-client": {
    en: "Restrict client company matter visibility to assigned members",
    de: "Mandatssichtbarkeit im Unternehmen auf zugewiesene Personen beschränken",
    "zh-TW": "設定客戶公司僅限加入案件的人員可查看案件",
    "zh-CN": "设置客户公司仅限加入案件的人员可查看案件",
  },
  "settings-matter-access-firm": {
    en: "Select default law firm members added automatically to new matters",
    de: "Standardmitglieder der Kanzlei für neue Mandate festlegen",
    "zh-TW": "設定新案件自動加入的事務所預設成員",
    "zh-CN": "设置新案件自动加入的律所默认成员",
  },
  "settings-notifications": {
    en: "Toggle email and in-app notification preferences per event",
    de: "E-Mail- und In-App-Benachrichtigungen je Ereignis umschalten",
    "zh-TW": "依事件個別開關電子郵件與站內通知提醒",
    "zh-CN": "按事件分别开关邮件和站内通知提醒",
  },
  "settings-audit-log": {
    en: "Filter organization audit events by type and date range, then export CSV",
    de: "Audit-Ereignisse nach Typ und Zeitraum filtern und als CSV exportieren",
    "zh-TW": "依事件與日期區間篩選組織稽核日誌並匯出 CSV",
    "zh-CN": "按事件和日期范围筛选组织审计日志并导出 CSV",
  },
  "settings-firm-sections": {
    en: "Law firm settings navigation covering workspace, team, access and account",
    de: "Einstellungsmenü für Kanzleien mit Arbeitsbereich, Team, Zugriff und Konto",
    "zh-TW": "律師事務所設定選單，涵蓋工作區、團隊、權限與帳戶",
    "zh-CN": "律所设置菜单，涵盖工作区、团队、权限与账户",
  },
  "settings-client-sections": {
    en: "Client organization settings navigation and company profile form",
    de: "Einstellungsmenü für Mandantenunternehmen und Unternehmensprofil",
    "zh-TW": "客戶公司設定選單與公司資料頁面",
    "zh-CN": "客户公司设置菜单与公司资料页面",
  },
};

export function pages(prefix) {
  const out = [];
  for (const s of SECTIONS) {
    const p = path.join(ROOT, prefix, s);
    if (!fs.existsSync(p)) continue;
    if (p.endsWith(".mdx")) out.push(p);
    else for (const f of fs.readdirSync(p).sort()) if (f.endsWith(".mdx")) out.push(path.join(p, f));
  }
  return out;
}

function slots(file) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const res = [];
  lines.forEach((l, i) => {
    const m = l.trim().match(SLOT);
    if (m) {
      const heading = lines.slice(0, i).reverse().find((x) => /^#{2,3} /.test(x)) || "";
      res.push({ id: m[1], what: m[2], role: m[3], url: m[4] || "", reuse: Boolean(m[5]), section: heading.replace(/^#+ /, "") });
    }
  });
  return res;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname;
const mode = isMain ? process.argv[2] || "guide" : null;
const have = (lang, id) => fs.existsSync(path.join(ROOT, "images/screenshots", lang, id + ".png"));
const haveWebp = (lang, id) => fs.existsSync(path.join(ROOT, "images/screenshots", lang, id + ".webp"));
const haveAllWebp = (id) => Object.keys(LANGS).every((l) => haveWebp(l, id));

if (mode === "guide") {
  const enAll = pages("").flatMap((f) => slots(f).map((s) => ({ ...s, page: path.relative(ROOT, f) })));
  const canonical = enAll.filter((s) => !s.reuse);
  const reuses = enAll.filter((s) => s.reuse);
  const dup = canonical.map((s) => s.id).filter((id, i, a) => a.indexOf(id) !== i);
  if (dup.length) {
    console.error("Duplicate canonical slot ids:", [...new Set(dup)].join(", "));
    process.exit(1);
  }
  const canonIds = new Set(canonical.map((s) => s.id));
  const dangling = reuses.filter((s) => !canonIds.has(s.id)).map((s) => `${s.page}:${s.id}`);
  if (dangling.length) {
    console.error("Reuse slot(s) missing canonical owner:", dangling.join(", "));
    process.exit(1);
  }
  const reusedOn = new Map();
  for (const r of reuses) {
    if (!reusedOn.has(r.id)) reusedOn.set(r.id, []);
    reusedOn.get(r.id).push(r.page);
  }
  const animatedCount = canonical.filter((s) => haveAllWebp(s.id)).length;
  let md = `# Screenshot guide (generated — do not edit by hand)

Regenerate with \`node scripts/screenshots.mjs guide\`. ${canonical.length} canonical slots (${animatedCount} animated WebP), +${reuses.length} cross-page reuses.

## How to shoot

1. Use the unified, desensitized mock accounts below (one client, one lawyer, one firm admin). Never use real people, live domains, real IDs, or host IP addresses.
2. Browser window 1440×900, \`deviceScaleFactor: 2\`, zoom 100%, light mode, pinned clock \`2026-11-18T10:30:00Z\`. Crop only if needed without hiding required controls.
3. Shoot every slot four times with the app language set to English, Deutsch, 繁體中文 and 简体中文 (plus Français for \`orbid_website\` shared slots). Save help-center shots as \`images/screenshots/<lang>/<id>.png\` (\`lang\` = \`en\`, \`de\`, \`zh-TW\`, \`zh-CN\`).
4. **Optional animated WebP loops**: Save interactive workflow loops at \`1280×800\` (\`< 1.5 MB\`, multi-frame animated WebP) as \`images/screenshots/<lang>/<id>.webp\` alongside the static \`.png\` (never delete the \`.png\`). When all four languages have \`<id>.webp\`, \`node scripts/screenshots.mjs apply\` automatically upgrades the slot to the CSS \`prefers-reduced-motion\` swap (\`orbid-motion-anim\` / \`orbid-motion-static\`) with native Mintlify lightbox support.
5. **Restrained mock indicator**: Render one subtle corner pill per screenshot (\`Sample data\` / \`Beispieldaten\` / \`範例資料\` / \`示例数据\` / \`Données d’exemple\`) with zero CTA occlusion and zero middle-dot separators (\`·\`/\`•\`). Do not append \`(Demo)\` / \`(示範)\` / \`(示例)\` inside names, titles, quote lines, or review findings.
6. **Watermark & network safety**: Intercept external IP probes (including \`**/cdn-cgi/trace*\`, \`ipify\`, and \`viewer-ip\`) to return RFC 5737 TEST-NET-1 \`192.0.2.1\` with fixed email and timestamp; assert zero real host IPs in DOM before saving.
7. Run \`node scripts/screenshots.mjs apply\`, \`node scripts/screenshots.mjs guide\`, and \`npm run test:docs\`, then review changed pages in \`npx mint dev\`.

## Unified 5-locale mock dataset

All email addresses use RFC 2606 reserved domains (\`example.com\` for client accounts, \`example.org\` for law firm accounts).

| Field | \`en\` | \`de\` | \`zh-TW\` | \`zh-CN\` | \`fr\` (website) |
| --- | --- | --- | --- | --- | --- |
| Client company | Acme Robotics Ltd. | Muster GmbH | 範例科技股份有限公司 | 示例科技有限公司 | Société Exemple SAS |
| Client signatory | Alex Morgan (\`alex.morgan@example.com\`) | Lena Weber (\`lena.weber@example.com\`) | 林雅婷 (\`yating.lin@example.com\`) | 林明远 (\`mingyuan.lin@example.com\`) | Camille Martin (\`camille.martin@example.com\`) |
| Counterparty | Nordwind Sensorik GmbH | Nordwind Sensorik GmbH | Nordwind Sensorik GmbH | Nordwind Sensorik GmbH | Nordwind Sensorik GmbH |
| Law firm | Example Legal LLP | Kanzlei Beispiel | 範例聯合法律事務所 | 示例联合律师事务所 | Cabinet Exemple Avocats |
| Firm Admin / Partner | Sarah Chen (\`sarah.chen@example.org\`) | Dr. Jonas Becker (\`jonas.becker@example.org\`) | 陳志明律師 (\`zhiming.chen@example.org\`) | 陈志明律师 (\`zhiming.chen@example.org\`) | Me Claire Dubois (\`claire.dubois@example.org\`) |
| Firm Associate | Daniel Park (\`daniel.park@example.org\`) | Katrin Hoffmann (\`katrin.hoffmann@example.org\`) | 張家豪律師 (\`jiahao.zhang@example.org\`) | 张嘉豪律师 (\`jiahao.zhang@example.org\`) | Me Lucas Moreau (\`lucas.moreau@example.org\`) |
| Firm Paralegal | Maya Lin (\`maya.lin@example.org\`) | Tobias Krause (\`tobias.krause@example.org\`) | 王怡君 (\`yijun.wang@example.org\`) | 王思琪 (\`siqi.wang@example.org\`) | Chloé Laurent (\`chloe.laurent@example.org\`) |
| Sample KYC files | \`sample-passport.pdf\`, \`sample-commercial-register.pdf\`, \`sample-shareholder-list.pdf\` | \`muster-reisepass.pdf\`, \`muster-handelsregister.pdf\`, \`muster-gesellschafterliste.pdf\` | \`範例-簽署人護照.pdf\`, \`範例-公司登記表.pdf\`, \`範例-股東名冊.pdf\` | \`示例-签字人护照.pdf\`, \`示例-营业执照.pdf\`, \`示例-股东名册.pdf\` | \`exemple-passeport.pdf\`, \`exemple-extrait-kbis.pdf\`, \`exemple-beneficiaires.pdf\` |
| Mock pill label | \`Sample data\` | \`Beispieldaten\` | \`範例資料\` | \`示例数据\` | \`Données d’exemple\` |

### Canonical mock matters (\`ORB-DEMO-*\`)

- \`ORB-DEMO-101\`: Mutual NDA Review — Nordwind Sensorik (\`quoted\`, EUR 1,200.00 net, Reverse charge €0.00, total EUR 1,200.00, valid 14 days / 11 days left to \`2026-11-29\`).
- \`ORB-DEMO-102\`: Set up a company in Germany (\`pending_review\`, client progress bar on Lawyer review).
- \`ORB-DEMO-103\`: Mutual NDA — Final Deliverable (\`delivered\`, 2 files including reviewed DOCX + reference translation DOCX, awaiting client receipt confirmation).
- \`ORB-DEMO-104\`: Trademark Licensing Enquiry (\`declined\` with client-visible reason, reopenable via Edit and resubmit).
- \`ORB-DEMO-105\`: Germany Distribution Agreement (\`in_progress\`, with one open KYC document re-request).
- \`ORB-DEMO-201\`: Paid NDA in Counsel workbench (3 findings: High BGB § 307, Medium oral disclosure window, Low affiliate access; 4 comments: 2 internal, 1 client, 1 both).
- \`ORB-DEMO-301\`: Intake Verify identity (\`sample-passport.pdf\` uploaded; commercial register and shareholder list awaiting upload).

## Slots

| # | id | page — section | role | app URL | what to show | reused on | en | de | zh-TW | zh-CN | anim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
`;
  canonical.forEach((s, i) => {
    const c = (l) => (have(l, s.id) ? "✅" : "⬜");
    const anim = haveAllWebp(s.id)
      ? "🎞️"
      : Object.keys(LANGS).some((l) => haveWebp(l, s.id))
        ? "⏳"
        : "—";
    const reused = reusedOn.has(s.id) ? reusedOn.get(s.id).join(", ") : "—";
    md += `| ${i + 1} | \`${s.id}\` | ${s.page} — ${s.section} | ${s.role} | \`${s.url}\` | ${s.what.replace(/\|/g, "/")} | ${reused} | ${c("en")} | ${c("de")} | ${c("zh-TW")} | ${c("zh-CN")} | ${anim} |\n`;
  });
  const miss = [];
  const byPage = new Map();
  for (const s of enAll) {
    if (!byPage.has(s.page)) byPage.set(s.page, []);
    byPage.get(s.page).push(s);
  }
  for (const [lang, pre] of Object.entries(LANGS)) {
    if (!pre) continue;
    for (const [pageRel, enSlots] of byPage.entries()) {
      const f = path.join(ROOT, pre, pageRel);
      if (!fs.existsSync(f)) {
        for (const s of enSlots) miss.push(`${lang}: ${s.id} (${pageRel})`);
        continue;
      }
      const trSlots = slots(f);
      for (const s of enSlots) {
        if (!trSlots.some((t) => t.id === s.id && t.reuse === s.reuse)) {
          miss.push(`${lang}: ${s.id}${s.reuse ? " [reuse]" : ""} (${pageRel})`);
        }
      }
    }
  }
  if (miss.length) md += `\n## Slots missing in translations\n\n${miss.map((m) => "- " + m).join("\n")}\n`;
  fs.mkdirSync(path.join(ROOT, "docs/screenshots"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "docs/screenshots/GUIDE.md"), md);
  console.log(`GUIDE.md: ${canonical.length} canonical slots (${animatedCount} animated), ${reuses.length} reuses, ${miss.length} missing in translations`);
}

if (mode === "apply") {
  let inserted = 0;
  let updated = 0;
  let animated = 0;
  for (const [lang, pre] of Object.entries(LANGS)) {
    for (const f of pages(pre)) {
      const lines = fs.readFileSync(f, "utf8").split("\n");
      let changed = false;
      for (let i = lines.length - 1; i >= 0; i--) {
        const m = lines[i].trim().match(SLOT);
        if (!m) continue;
        const id = m[1];
        const img = `/images/screenshots/${lang}/${id}.png`;
        if (!have(lang, id)) continue;
        const useWebp = haveAllWebp(id);
        const webp = `/images/screenshots/${lang}/${id}.webp`;
        const rawAlt = m[2].replace(/"/g, "'");
        const prefix = /Orbid/i.test(rawAlt) ? "" : (lang.startsWith("zh") ? "Orbid AI " : "Orbid AI: ");
        const alt = `${prefix}${rawAlt}`;
        const caption = (CAPTIONS[id] && CAPTIONS[id][lang] ? CAPTIONS[id][lang] : "").replace(/"/g, "'");
        const indent = lines[i].match(/^(\s*)/)[1];
        const expectedOpen = caption ? `${indent}<Frame caption="${caption}">` : `${indent}<Frame>`;
        const expectedClose = `${indent}</Frame>`;
        const expectedBlock = useWebp
          ? [
              expectedOpen,
              `${indent}  <div className="orbid-motion-anim">`,
              `${indent}    <img src="${webp}" alt="${alt}" width="1280" height="800" loading="lazy" />`,
              `${indent}  </div>`,
              `${indent}  <div className="orbid-motion-static">`,
              `${indent}    <img src="${img}" alt="${alt}" width="1440" height="900" loading="lazy" />`,
              `${indent}  </div>`,
              expectedClose,
            ]
          : [
              expectedOpen,
              `${indent}  <img src="${img}" alt="${alt}" width="1440" height="900" />`,
              expectedClose,
            ];
        if (useWebp) animated++;
        const nextOpen = (lines[i + 1] || "").trim();
        if (nextOpen === "<Frame>" || /^<Frame\s+caption="[^"]*">$/.test(nextOpen)) {
          let closeIdx = -1;
          for (let j = i + 2; j <= Math.min(lines.length - 1, i + 12); j++) {
            if (lines[j].trim() === "</Frame>") {
              closeIdx = j;
              break;
            }
          }
          if (closeIdx !== -1) {
            const existingBlock = lines.slice(i + 1, closeIdx + 1);
            if (existingBlock.join("\n").includes(`src="${img}"`)) {
              if (existingBlock.join("\n") !== expectedBlock.join("\n")) {
                lines.splice(i + 1, existingBlock.length, ...expectedBlock);
                changed = true;
                updated++;
              }
              continue;
            }
          }
        }
        lines.splice(i + 1, 0, ...expectedBlock);
        changed = true;
        inserted++;
      }
      if (changed) fs.writeFileSync(f, lines.join("\n"));
    }
  }
  console.log(`inserted ${inserted}, updated ${updated} screenshots (${animated} animated placements)`);
}
