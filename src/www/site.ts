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
							.children(hero.badge.text, " ↗"),
						h.h1.children(hero.title),
						h.p.children(hero.description),
						h.div.children(
							button(hero.primaryCta),
							h.a.attr("href", "#tour").children(hero.secondaryCta.text, " ↓"),
						),
						ask(),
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
		h.section.attr("id", "story").children(
			h.h2.children(story.title),
			copy.story.map(text => h.p.children(text)),
			h.blockquote.children(
				story.testimonial.quote,
				h.small.children(
					story.testimonial.author.name,
					" · ",
					story.testimonial.author.title,
				),
			),
		),
		h.section.children(
			h.h2.children(problems.title),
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
								h.h3.children(f.name),
								h.p.children(f.description),
							),
						),
					),
			),
		h.section.children(
			h.h2.children(reviews.title),
			h.div
				.class("grid")
				.children(
					reviews.testimonials.map(t => h.blockquote.children(t.quote)),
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
									h.h3.children(t.name, " · ", t.priceMonthly, t.priceSuffix),
									h.p.children(t.description),
									h.ul.children(t.features.map(f => h.li.children(f))),
									button({ href: t.href, text: t.ctaText }),
								),
						),
					),
			),
		h.section.attr("id", "faq").children(
			h.h2.children(faq.title),
			faq.faqs.map(q =>
				h.details.children(
					h.summary.children(q.question),
					h.p.children(q.answer),
				),
			),
		),
		h.section.children(h.h2.children(cta.title), button(cta.primaryCta)),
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
			page(home + slug, lang, meta, h => {
				const link = (item: { href: string; name: string }) =>
					h.a
						.attr(
							"href",
							item.href.startsWith("#") ? home + item.href : item.href,
						)
						.children(item.name)
				return h.div.class("site").children(
					h.header.children(
						h.a
							.class("brand")
							.attr("href", home)
							.children(
								h.img
									.attr("src", "/app/icons/icon-192x192.png")
									.attr("alt", ""),
								"Tilly",
							),
						h.nav
							.attr(
								"aria-label",
								lang === "en" ? "Main navigation" : "Hauptnavigation",
							)
							.children(nav.navigation.map(link)),
						h.a
							.attr("href", `/${lang === "en" ? "de" : "en"}/${slug}`)
							.attr("lang", lang === "en" ? "de" : "en")
							.attr("aria-label", lang === "en" ? "Deutsch" : "English")
							.children(lang === "en" ? "DE" : "EN"),
						h.a.class("cta").attr("href", nav.cta.href).children(nav.cta.text),
					),
					body(h),
					h.footer.children(
						footer.navigation.main.map(link),
						footer.navigation.social.map(link),
						link({ name: "Feedback", href: home + "feedback" }),
					),
				)
			})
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
				description: copy.MinimalMarketingLayout.description,
			},
			h =>
				h.main.class("prose").children(
					h.h1.children("Blog"),
					posts.map(p =>
						h.article.children(
							h.h2.children(
								h.a
									.attr("href", home + "blog/" + p.slug)
									.children(p.meta.title),
							),
							h.time.children(p.meta.pubDate),
							h.p.children(p.meta.description),
						),
					),
				),
		)
		for (const p of posts)
			site("blog/" + p.slug, p.meta, h =>
				h.main.class("prose").children(
					h.a
						.attr("href", home + "blog")
						.class("back-to-blog")
						.children(lang === "en" ? "← Back to blog" : "← Zurück zum Blog"),
					h.h1.children(p.meta.title),
					h.p.children(p.meta.description),
					h.small.children(
						p.meta.author?.name,
						" · ",
						h.time.children(p.meta.pubDate),
						p.meta.tags?.map(tag => h.span.children(" · ", tag)),
					),
					prose(h, p.document),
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
