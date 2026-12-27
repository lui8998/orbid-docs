# Orbid product documentation

Orbid documentation for client intake, legal matters, counsel review, and delivery. English is the content baseline; the same pages are maintained in German, Traditional Chinese, and Simplified Chinese.

## Documentation

- [English](index.mdx)
- [Deutsch](de/index.mdx)
- [繁體中文](zh-TW/index.mdx)
- [简体中文](zh-CN/index.mdx)

The manual covers intake, identity documents, review, quotes and payment, client and lawyer workspaces, document delivery, and team administration.

## Development

```bash
npm run dev
npm run test:docs
npm run validate:docs
npm run check:links -- --check-anchors
```

Update English first and synchronize the corresponding translations. In `docs.json`, Mintlify's `zh-Hant` and `zh-Hans` language entries point to the `zh-TW` and `zh-CN` directories. Update navigation in all four languages when adding pages.

The `.mintignore` file excludes historical material from publication. The website maintains the [price list](https://orbidlegal.com/pricing).

## Indexing and locale codes

- Pages under `admin/`, `clients/` and `law-firms/`, and `help/sign-in-code`, carry `noindex: true` in every language. They are task documentation for signed-in users and should not compete with orbidlegal.com in search. Exceptions that stay indexable in every language: `clients/quotes-and-payment`, `clients/submit-a-matter`, `clients/identity-documents` (buyer-decision guides), plus `help/faq` and `help/glossary`. Add the flag to any other new page in those sections.
- The `zh-CN` and `zh-TW` directories are the content folders for Mintlify's `zh-Hans` and `zh-Hant` language entries in `docs.json`, and Mintlify derives hreflang from those entries. The marketing site uses `zh` and `zh-HK`. Mintlify has no Hong Kong variant, so the codes cannot be made identical. Keep Traditional Chinese on `zh-Hant`, written in Taiwan terminology, and do not cross-link docs and marketing hreflang sets.
