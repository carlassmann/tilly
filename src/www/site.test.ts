import { expect, test } from "bun:test"
import { pages } from "./site"

test("public routes render localized documents without client JavaScript", async () => {
	const routes = pages({ guide: false, origin: "https://site.test" })
	const output = []
	for (const [path, render] of routes) {
		const { lang, head, html } = await render()
		output.push({
			path,
			lang,
			title: head.match(/<title[^>]*>([^<]+)<\/title>/)?.[1],
			canonical: head.includes(`href="https://site.test${path}"`),
			content:
				html.includes("<h1") ||
				html.includes('id="root"') ||
				html.includes('id="demo"'),
			guide: html.includes("data-syntwin-open"),
		})
	}
	expect(
		output.map(
			p =>
				`${p.lang} ${p.path}: ${p.title}${p.canonical && p.content && !p.guide ? "" : " (invalid)"}`,
		),
	).toMatchInlineSnapshot(`
		[
		  "en /app/: Tilly - Personal Relation Helper",
		  "en /demo/phone: Tilly",
		  "en /en/: Tilly - Your Personal Relationship Assistant",
		  "en /en/404: 404",
		  "en /en/blog: Blog · Tilly",
		  "en /en/blog/pragmatic-relationship-journaling: Notes and Reminders: Pragmatic Relationship Journaling",
		  "en /en/blog/self-hosting: How to Self-Host Tilly",
		  "en /en/feedback: Feedback",
		  "en /en/privacy: Privacy Policy",
		  "en /en/imprint: Imprint",
		  "de /de/: Tilly - Dein persönlicher Freundschaftsassistent",
		  "de /de/404: 404",
		  "de /de/blog: Blog · Tilly",
		  "de /de/blog/pragmatic-relationship-journaling: Notizen und Erinnerungen: Pragmatisches Beziehungs-Journaling",
		  "de /de/blog/self-hosting: Tilly selbst hosten",
		  "de /de/feedback: Feedback",
		  "de /de/privacy: Datenschutzerklärung",
		  "de /de/imprint: Impressum",
		]
	`)
})
