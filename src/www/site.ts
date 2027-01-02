import { readFileSync, readdirSync } from "node:fs"
import { Effect, Result, Schema } from "effect"
import { Head } from "effect/ui"
import {
	Html,
	HtmlHead,
	HtmlServer,
	Markdown,
	MarkdownParser,
} from "effect/ui/html"
import en from "./en.json" with { type: "json" }
import de from "./de.json" with { type: "json" }

type H = Html.H<never>
type Locale = "en" | "de"
const Metadata = Schema.Struct({
	title: Schema.String,
	description: Schema.String,
	ogImage: Schema.optional(Schema.String),
	pubDate: Schema.optional(Schema.String),
	tags: Schema.optional(Schema.Array(Schema.String)),
	author: Schema.optional(
		Schema.Struct({
			name: Schema.String,
			role: Schema.String,
			avatar: Schema.String,
		}),
	),
})
function read(path: string) {
	const input = readFileSync(path, "utf8")
	const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(input)
	if (!parts) throw new Error(`Missing frontmatter: ${path}`)
	const meta = Schema.decodeUnknownSync(Metadata)(JSON.parse(parts[1]))
	const parsed = MarkdownParser.parseMarkdown(parts[2])
	if (Result.isFailure(parsed))
		throw new Error(`${path}: ${parsed.failure.message}`)
	return { meta, document: parsed.success }
}

function headingText(node: Markdown.Inline): string {
	if ("content" in node) return node.content.map(headingText).join("")
	if ("value" in node) return node.value
	return node._tag === "Image" ? node.alt : " "
}

function prose(h: H, document: Markdown.Document) {
	const ids = new Set<string>()
	return Markdown.view(h, document, {
		views: {
			Heading(h, heading, content) {
				// Preserve Astro's heading fragments, including repeated spaces and accents.
				const slug = heading.content
					.map(headingText)
					.join("")
					.toLowerCase()
					.replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "")
					.replaceAll(" ", "-")
				let id = slug
				for (let n = 1; ids.has(id); n++) id = `${slug}-${n}`
				ids.add(id)
				return (h[`h${heading.level}`] as typeof h.h1)
					.attr("id", id)
					.children(content)
			},
		},
	})
}

function byline(h: H, meta: typeof Metadata.Type) {
	return [
		h.div.class("publication").children(
			h.time.children(meta.pubDate),
			meta.tags?.map(tag => h.span.children(tag)),
		),
		meta.author &&
			h.div
				.class("author")
				.children(
					h.img.attr("src", meta.author.avatar).attr("alt", meta.author.name),
					h.div.children(meta.author.name, h.small.children(meta.author.role)),
				),
	]
}

const symbols: Record<string, string> = {
	PersonHearts: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
	Bell: "M5 10a7 7 0 0 1 14 0c0 4 2 4 2 6q0 2-3 2H6q-3 0-3-2c0-2 2-2 2-6M9 18a3 3 0 0 0 6 0",
	PhoneFill: "M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3M11 19h2",
	Chat: "M7 3h10q5 0 5 5v6q0 5-5 5h-5l-4 3v-3H7q-5 0-5-5V8q0-5 5-5M7 11h.5m4 0h.5m4 0h.5",
	Download:
		"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M14 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 13v3",
	CloudCheck: "M10 10a5 5 0 1 0-3 9h11a4 4 0 1 0-2-7M6 9a6 6 0 0 1 12 2",
	Twitter: "M3 3h5l13 18h-5zM21 3l-7 8M10 14l-7 7",
	Github:
		"M9 22v-3q0-2 1-3Q2 15 4 7L4 3l4 2q4-1 8 0l4-2v4q2 8-6 9 1 1 1 3v3M9 20q-4 1-5-2l-2-1",
}
function symbol(h: H, name: string) {
	return h.svg
		.attrs({
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			"stroke-width": "1.3",
			"stroke-linecap": "round",
			"aria-hidden": "true",
		})
		.children(h.path.attr("d", symbols[name]))
}

function landing(h: H, copy: typeof en, guide: boolean) {
	const {
		ProductDemo: demo,
		FeatureGridCentered: features,
		FeatureGridOffset: problems,
		Testimonials: reviews,
		Pricing: pricing,
		FAQ: faq,
		CTA: cta,
		ContentWithTestimonial: story,
	} = copy
	const { hero, end } = demo
	const german = demo.locale === "de"
	const button = (link: { href: string; text: string }) =>
		h.a.class("cta").attr("href", link.href).children(link.text)
	const ask = () =>
		guide ? h.button.attr("data-syntwin-open", "").children(end.syntwin) : null
	return h.main.children(
		h.div.class("tour").children(
			h.div.class("scenes").children(
				h.section
					.attr("data-demo-scene", "intro")
					.children(
						h.a
							.class("badge")
							.attr("href", hero.badge.href)
							.children(
								h.span.children(hero.badge.text),
								hero.badge.description,
								" →",
							),
						h.h1.children(hero.title),
						h.p.children(hero.description),
						h.div.children(
							button(hero.primaryCta),
							h.a.attr("href", "#tour").children(hero.secondaryCta.text, " ↓"),
						),
					),
				demo.scenes.slice(1).map((scene, index) =>
					h.section
						.attr("data-demo-scene", scene.id)
						.attr("id", index === 0 ? "tour" : scene.id)
						.children(
							h.small.children(demo.title, " · 0", String(index + 1)),
							h.h2.children(scene.title),
							h.p.children(scene.body),
						),
				),
				h.section.children(
					h.h2.children(end.title),
					h.p.children(end.body),
					button(end.app),
					ask(),
				),
			),
			h.aside.children(
				h.iframe
					.attr("title", demo.title)
					.attr("src", `/demo/phone?lang=${demo.locale}`),
				h.button
					.attr("data-try", "")
					.children(
						h.span.children(german ? "Ausprobieren" : "Try the app"),
						h.span.children(german ? "Zurück zur Tour" : "Back to the tour"),
					),
			),
		),
		h.section
			.attr("id", "story")
			.children(
				h.h2.children(story.title),
				h.div.children(
					copy.story.map((text, i) =>
						h.p.children(i ? h.b.children(text) : text),
					),
				),
				h.blockquote.children(
					"“",
					story.testimonial.quote,
					"”",
					h.div
						.class("author")
						.children(
							h.img
								.attr("src", story.testimonial.author.avatar)
								.attr("alt", ""),
							h.div.children(
								story.testimonial.author.name,
								h.small.children(story.testimonial.author.title),
							),
						),
				),
			),
		h.section
			.class("problems")
			.children(
				h.div.children(
					h.h2.children(problems.title),
					h.p.children(problems.subtitle),
				),
				h.div
					.class("grid")
					.children(
						problems.problems.map(p =>
							h.article.children(
								h.h3.children(p.name),
								h.p.children(p.description),
							),
						),
					),
			),
		h.section
			.attr("id", "features")
			.children(
				h.h2.children(features.title),
				h.p.children(features.description),
				h.div
					.class("grid")
					.children(
						features.features.map(f =>
							h.article.children(
								symbol(h, f.icon),
								h.h3.children(f.name),
								h.p.children(f.description),
							),
						),
					),
			),
		h.section
			.class("reviews")
			.children(
				h.h2.children(reviews.title),
				h.p.children(reviews.subtitle),
				h.div
					.class("grid")
					.children(
						reviews.testimonials.map(t =>
							h.blockquote.children("“", t.quote, "”"),
						),
					),
			),
		h.section
			.attr("id", "experience")
			.children(
				h.h2.children(pricing.title),
				h.p.children(pricing.subtitle),
				h.div
					.class("grid")
					.children(
						pricing.tiers.map(t =>
							h.article
								.class(t.featured ? "featured" : "")
								.children(
									h.h3.attr("id", t.id).children(t.name),
									h.div.children(
										h.strong.children(t.priceMonthly),
										t.priceSuffix,
									),
									h.p.children(t.description),
									h.ul.children(t.features.map(f => h.li.children(f))),
									button({ href: t.href, text: t.ctaText }),
								),
						),
					),
			),
		h.section
			.attr("id", "faq")
			.children(
				h.h2.children(faq.title),
				h.div.children(
					faq.faqs.map(q =>
						h.details
							.attr("name", "faq")
							.children(h.summary.children(q.question), h.p.children(q.answer)),
					),
				),
			),
		h.section
			.class("closing")
			.children(
				h.div.children(h.h2.children(cta.title), button(cta.primaryCta)),
			),
	)
}

export function pages(options: { guide: boolean; origin: string }) {
	const paths = new Map<
		string,
		() => Promise<{ html: string; head: string; lang: string }>
	>()
	function page(
		path: string,
		lang: Locale,
		meta: typeof Metadata.Type,
		view: (
			h: H,
		) => Html.Element<
			never,
			never,
			Html.EventsOf<"div">,
			HTMLDivElement,
			"div"
		>,
		extra = "",
	) {
		const url = new URL(path, options.origin).href
		const image = new URL(meta.ogImage ?? "/og.png", options.origin).href
		const component = Html.component({
			name: "Page",
			model: Schema.Struct({}),
			message: Schema.Never,
		}).make({
			init: () => ({}),
			update: $ => $.model,
			head: () => [
				Head.title(meta.title),
				HtmlHead.link({ rel: "canonical", href: url }),
				HtmlHead.meta({ name: "description", content: meta.description }),
				...Object.entries({
					"og:title": meta.title,
					"og:description": meta.description,
					"og:image": image,
					"og:url": url,
					"og:type": meta.pubDate ? "article" : "website",
				}).map(([property, content]) => HtmlHead.meta({ property, content })),
				HtmlHead.meta({ name: "twitter:card", content: "summary_large_image" }),
			],
			view,
		})
		paths.set(path, async () => {
			const { head, html, failures } = await Effect.runPromise(
				HtmlServer.renderToHtml(component, {}),
			)
			if (failures.length)
				throw new Error(`Failed to render ${path}: ${JSON.stringify(failures)}`)
			return { lang, head: head + extra, html }
		})
	}
	page(
		"/app/",
		"en",
		{
			title: "Tilly - Personal Relation Helper",
			description: en.MinimalMarketingLayout.description,
		},
		h =>
			h.div.children(
				h.div
					.attr("id", "splash")
					.attr("aria-busy", "true")
					.children(
						h.img
							.attr("src", "/app/icons/icon-192x192.png")
							.attr("width", "96")
							.attr("alt", ""),
						"Tilly",
					),
				h.div.attr("id", "root"),
			),
		`<link rel="manifest" href="/app/manifest.json"><link rel="apple-touch-icon" href="/app/icons/icon-152x152.png"><meta name="theme-color" content="#10756e">`,
	)
	page(
		"/demo/phone",
		"en",
		{ title: "Tilly", description: "Demo" },
		h => h.div.attr("id", "demo"),
		`<meta name="robots" content="noindex,nofollow">`,
	)
	for (const lang of ["en", "de"] as const) {
		const copy = lang === "en" ? en : de
		const home = `/${lang}/`
		const blogDescription =
			lang === "en"
				? "Tips and tricks on being a better friend with Tilly"
				: "Tipps und Tricks, um mit Tilly ein besserer Freund zu sein"
		const posts = readdirSync("src/content/blog", { withFileTypes: true })
			.filter(dir => dir.isDirectory())
			.sort((a, b) => a.name.localeCompare(b.name, "en"))
			.map(dir => ({
				slug: dir.name,
				...read(`src/content/blog/${dir.name}/${lang}.md`),
			}))
		function site(
			slug: string,
			meta: typeof Metadata.Type,
			body: (h: H) => ReturnType<typeof landing>,
		) {
			const { Navbar: nav, Footer: footer } = copy
			page(
				home + slug,
				lang,
				meta,
				h => {
					const menu = lang === "en" ? "Menu" : "Menü"
					const languages = nav.languages.map(item => ({
						...item,
						href: item.href + slug,
					}))
					const link = (item: { href: string; name: string }) =>
						h.a
							.attr(
								"href",
								item.href.startsWith("#") ? home + item.href : item.href,
							)
							.children(
								item.href === "#experience" &&
									lang === "en" &&
									["feedback", "privacy", "imprint"].includes(slug)
									? "Pricing"
									: item.name,
							)
					return h.div.class("site").children(
						h.header.children(
							h.div.class("bar").children(
								h.a
									.class("brand")
									.attr("aria-label", "Tilly")
									.attr("href", home)
									.children(
										h.img.attr("src", "/favicon.ico").attr("alt", ""),
										h.span.children("Tilly"),
									),
								h.nav
									.attr(
										"aria-label",
										lang === "en" ? "Main navigation" : "Hauptnavigation",
									)
									.children(nav.navigation.map(link)),
								h.button
									.class("language")
									.attr("popovertarget", "languages")
									.attr("aria-label", lang === "en" ? "Language" : "Sprache")
									.children(lang === "en" ? "🇺🇸" : "🇩🇪"),
								h.div
									.attr("id", "languages")
									.attr("popover", "auto")
									.children(languages.map(link)),
								h.a
									.class("cta")
									.attr("href", nav.cta.href)
									.children(nav.cta.text),
								h.button
									.class("menu-toggle")
									.attr("commandfor", "mobile-menu")
									.attr("command", "show-modal")
									.attr("aria-label", menu)
									.children(h.span),
								h.dialog
									.attr("id", "mobile-menu")
									.attr("closedby", "any")
									.attr("aria-labelledby", "menu-title")
									.children(
										h.strong.attr("id", "menu-title").children(menu),
										h.p.children(
											lang === "en"
												? "Open the navigation to choose where you want to go."
												: "Öffne die Navigation, um einen Bereich auszuwählen.",
										),
										h.button
											.attr("commandfor", "mobile-menu")
											.attr("command", "close")
											.attr("aria-label", lang === "en" ? "Close" : "Schließen")
											.children("×"),
										nav.navigation.map(link),
									),
							),
						),
						body(h),
						h.footer.children(
							h.nav
								.attr("aria-label", "Footer")
								.children(footer.navigation.main.map(link)),
							h.div.children(link(languages[0]), "•", link(languages[1])),
							h.div
								.class("social")
								.children(
									footer.navigation.social.map(item =>
										h.a
											.attr("href", item.href)
											.attr("aria-label", item.name)
											.children(symbol(h, item.icon)),
									),
								),
							h.p.children(
								`© ${new Date().getFullYear()} Tilly. All rights reserved.`,
							),
						),
					)
				},
				`<script type="module">const menu = document.getElementById("mobile-menu"); menu.addEventListener("click", event => { if (event.target.closest("a")) menu.close() })</script>`,
			)
		}
		site("", copy.MinimalMarketingLayout, h => landing(h, copy, options.guide))
		site("404", { title: "404", description: "404" }, h =>
			h.main
				.class("prose")
				.children(
					h.h1.children(
						lang === "en" ? "Page not found" : "Seite nicht gefunden",
					),
					h.a.attr("href", home).children("Tilly"),
				),
		)
		site(
			"blog",
			{
				title: "Blog · Tilly",
				description: blogDescription,
			},
			h =>
				h.main.class("blog").children(
					h.h1.children("Blog"),
					h.p.children(blogDescription),
					posts.map(p =>
						h.article.children(
							h.a
								.attr("href", home + "blog/" + p.slug)
								.children(
									h.h2.children(p.meta.title),
									h.p.children(p.meta.description),
									byline(h, p.meta),
								),
						),
					),
				),
		)
		for (const p of posts)
			site("blog/" + p.slug, p.meta, h =>
				h.main.class("blog post").children(
					h.a
						.attr("href", home + "blog")
						.class("back-to-blog")
						.children(lang === "en" ? "← Back to blog" : "← Zurück zum Blog"),
					h.h1.children(p.meta.title),
					h.p.children(p.meta.description),
					byline(h, p.meta),
					h.article.class("prose").children(prose(h, p.document)),
				),
			)
		for (const slug of ["feedback", "privacy", "imprint"]) {
			const p = read(`src/pages/${lang}/${slug}.md`)
			site(slug, p.meta, h =>
				h.main.class("prose").children(prose(h, p.document)),
			)
		}
	}
	return paths
}
