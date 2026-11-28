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
