# Blog Posts

## Structure

```
src/content/blog/{slug}/
  en.md
  de.md
public/blog/{slug}/
  og.png
```

## Frontmatter

Use JSON between the two delimiters. The build checks the fields with Effect Schema.

```text
---
{
  "title": "Post Title",
  "description": "Meta description",
  "pubDate": "October 7 2025",
  "tags": ["technical"],
  "ogImage": "/blog/post-slug/og.png"
}
---
```

## OG Images

Install Chromium once with `bunx playwright install chromium`.

```bash
bun scripts/og.ts \
  --heading="Title" \
  --tagline="Tagline" \
  --out=public/blog/slug/og.png
```

Images are 1200x630px. Use short, punchy text.
