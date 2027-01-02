import { expect, test } from "bun:test"
import { pages } from "./site"

test("language choices preserve the route and the mobile menu uses localized links", async () => {
	const routes = pages({ guide: true, origin: "https://site.test" })
	const missing: string[] = []
	function check(html: string | undefined, fragment: string) {
		if (!html?.includes(fragment)) missing.push(fragment)
	}
	for (const lang of ["en", "de"]) {
		for (const slug of [
			"",
			"blog",
			"blog/self-hosting",
			"imprint",
			"privacy",
			"feedback",
		]) {
			const { html } = await routes.get(`/${lang}/${slug}`)!()
			const choices = html.match(/<div id="languages".*?<\/div>/)?.[0]
			check(choices, `href="/en/${slug}">English</a>`)
			check(choices, `href="/de/${slug}">Deutsch</a>`)
			const mobile = html.match(/<dialog id="mobile-menu".*?<\/dialog>/)?.[0]
			check(mobile, lang === "de" ? ">Menü<" : ">Menu<")
			check(mobile, html.match(/<nav [^>]+>(.*?)<\/nav>/)![1])
			check(html, `href="/${lang}/privacy"`)
			check(html, `href="/${lang}/imprint"`)
		}
		const { html } = await routes.get(`/${lang}/blog`)!()
		check(html, `<article><a href="/${lang}/blog/self-hosting"><h2>`)
		check(html, `src="/images/avatars/carl.webp" alt="Carl Assmann"`)
	}
	expect(missing).toMatchInlineSnapshot(`[]`)
})

test("localized navigation, blog return links and Markdown fragments", async () => {
	const routes = pages({ guide: false, origin: "https://site.test" })
	const output = []
	for (const lang of ["en", "de"]) {
		const post = await routes.get(`/${lang}/blog/self-hosting`)!()
		const privacy = await routes.get(`/${lang}/privacy`)!()
		output.push({
			navigation: post.html.match(/<nav .*?<\/nav>/)?.[0],
			back: post.html.match(/<main[^>]*>(<a .*?<\/a>)<h1>/)?.[1],
			post: post.html.match(/<h[23] id="(?:deployment|3-|bonus-)[^"]+">/g),
			rights: privacy.html.match(/<h2 id="[^"]+">[^<]*\((?:GDPR|DSGVO)\)/)?.[0],
		})
	}
	expect(output).toMatchInlineSnapshot(`
	  [
	    {
	      "back": "<a href="/en/blog" class="back-to-blog">← Back to blog</a>",
	      "navigation": "<nav aria-label="Main navigation"><a href="/en/#features">Features</a><a href="/en/#experience">Experience</a><a href="/en/#faq">FAQ</a><a href="/en/blog">Blog</a></nav>",
	      "post": [
	        "<h2 id="deployment-steps">",
	        "<h3 id="3-get-google-gemini-api-key">",
	        "<h2 id="bonus-skip-website">",
	      ],
	      "rights": "<h2 id="your-rights-gdpr">Your Rights (GDPR)",
	    },
	    {
	      "back": "<a href="/de/blog" class="back-to-blog">← Zurück zum Blog</a>",
	      "navigation": "<nav aria-label="Hauptnavigation"><a href="/de/#features">Funktionen</a><a href="/de/#experience">Tarife</a><a href="/de/#faq">FAQ</a><a href="/de/blog">Blog</a></nav>",
	      "post": [
	        "<h2 id="deployment-schritte">",
	        "<h3 id="3-google-gemini-api-schlüssel-besorgen">",
	        "<h2 id="bonus-website-überspringen">",
	      ],
	      "rights": "<h2 id="deine-rechte-dsgvo">Deine Rechte (DSGVO)",
	    },
	  ]
	`)
})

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
