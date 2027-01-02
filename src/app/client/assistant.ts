import { Effect } from "effect"
import { Mount } from "effect/ui"
import { Action, Message, type Line } from "./model"
import { QuickSearch } from "./motion"
import { authButtons, icon, markdown, type UI } from "./view"
import "./assistant.css"

const Composer = Mount.make("Chat composer", {}, (form: HTMLFormElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		const input = form.querySelector("textarea")!
		input.addEventListener(
			"keydown",
			event => {
				if (
					event.key !== "Enter" ||
					event.shiftKey ||
					event.isComposing ||
					!matchMedia("(hover: hover) and (pointer: fine)").matches
				)
					return
				event.preventDefault()
				if (!event.repeat && form.querySelector("button[type=submit]:enabled"))
					form.requestSubmit()
			},
			{ signal },
		)
		form.addEventListener(
			"click",
			event => {
				if (event.target instanceof Element && event.target.closest(".starter"))
					input.focus()
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

// Keep the newest reply above the floating input, unless reading older messages.
const History = Mount.make("Chat history", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		const form = node.querySelector("form")!
		let following = true
		window.addEventListener(
			"scroll",
			() => {
				following =
					document.documentElement.scrollHeight - innerHeight - scrollY < 64
			},
			{ signal },
		)
		form.addEventListener(
			"submit",
			() => {
				following = true
			},
			{ signal },
		)
		function layout() {
			const view = window.visualViewport
			const keyboard =
				view && form.matches(":focus-within")
					? Math.max(0, innerHeight - view.height - view.offsetTop)
					: 0
			node.style.setProperty("--keyboard", `${keyboard}px`)
			node.style.setProperty("--composer-height", `${form.offsetHeight}px`)
			if (following) window.scrollTo(0, document.documentElement.scrollHeight)
		}
		const observer = new ResizeObserver(layout)
		observer.observe(node, { box: "content-box" })
		observer.observe(form)
		window.visualViewport?.addEventListener("resize", layout, { signal })
		window.visualViewport?.addEventListener("scroll", layout, { signal })
		return Effect.sync(() => {
			controller.abort()
			observer.disconnect()
		})
	}),
)

function starters({ people, m, data, t }: UI) {
	const recent = people.reduce<(typeof people)[number] | undefined>(
		(last, person) => (!last || person.updated > last.updated ? person : last),
		undefined,
	)
	const name = recent?.name || t("someone", "jemandem")
	const ids = new Set(people.map(person => person.id))
	const due = data.entries.filter(
		entry =>
			entry.kind === "reminder" &&
			!entry.deleted &&
			!entry.done &&
			entry.date <= m.today &&
			ids.has(entry.personId),
	)
	const person = people.find(p => p.id === due[0]?.personId)
	return [
		t(
			`I spoke with ${name} today about…`,
			`Ich habe heute mit ${name} über … gesprochen.`,
		),
		t(
			`Remind me next week to ask ${name} about…`,
			`Erinnere mich nächste Woche daran, ${recent?.name || "jemanden"} nach … zu fragen.`,
		),
		!recent
			? t(
					"Add a new person to my journal",
					"Füge eine Person zu meinem Tagebuch hinzu",
				)
			: due.length > 1
				? t(
						"Suggest a text for each reminder due today.",
						"Schlage für jede fällige Erinnerung eine Nachricht vor.",
					)
				: person
					? t(
							`Suggest a text for my reminder for ${person.name}.`,
							`Schlage eine Nachricht zu meiner Erinnerung für ${person.name} vor.`,
						)
					: t(`What do you know about ${name}?`, `Was weißt du über ${name}?`),
	]
}

function composer(ui: UI, empty: boolean) {
	const { h, m, data, t, run } = ui
	const disabled = m.busy || data.generating || !m.online
	const placeholder = !m.online
		? t(
				"Chat requires an internet connection",
				"Der Chat benötigt eine Internetverbindung",
			)
		: data.generating
			? t("Generating response…", "Antwort wird erstellt…")
			: empty
				? t("Ask Tilly…", "Frag Tilly…")
				: t("Reply to Tilly…", "Antworte Tilly…")
	return h.form
		.key("composer")
		.onMount(Composer({}))
		.on("submit", run(Action.Send({ text: m.prompt })), {
			preventDefault: true,
		})
		.children(
			h.div.class("composer").children(
				h.textarea
					.onMount(QuickSearch({}))
					.attr("rows", empty ? "2" : "1")
					.attr("aria-label", t("Message to Tilly", "Nachricht an Tilly"))
					.attr("placeholder", placeholder)
					.prop("disabled", disabled)
					.prop("value", m.busy || data.generating ? "" : m.prompt)
					.on("input", ({ value }) => Message.Prompt({ text: value })),
				data.generating
					? h.button
							.attr("type", "button")
							.class("danger")
							.on("click", run(Action.Stop()))
							.children(icon(h, "x-lg"), t("Stop", "Stopp"))
					: h.button
							.attr("type", "submit")
							.class("primary")
							.prop("disabled", disabled || !m.prompt.trim())
							.children(icon(h, "chevron-up"), t("Send", "Senden")),
			),
			empty
				? starters(ui).map(text =>
						h.button
							.attr("type", "button")
							.class("starter")
							.prop("disabled", disabled)
							.on("click", Message.Prompt({ text }))
							.children(icon(h, "chevron-up"), text),
					)
				: null,
		)
}

function message({ h, people, go, t }: UI, line: Line) {
	if (line.user) return h.p.children(line.text)
	const result = line.result
	if (!result) return markdown(h, line.text)
	const links = result.people.flatMap(id => {
		const person = people.find(p => p.id === id)
		if (!person) return []
		const path = `people/${encodeURIComponent(id)}${result.reminders ? "?tab=reminders" : ""}`
		return [
			h.a
				.attr("href", `/app/${path}`)
				.on(
					"click",
					({ ctrl, meta, shift, alt, button }) =>
						ctrl || meta || shift || alt || button !== 0 ? undefined : go(path),
					{ preventDefault: true },
				)
				.children(
					person.name === result.title || person.name === line.text
						? t("View person", "Person anzeigen")
						: person.name,
				),
		]
	})
	return h.div
		.class("chat-result")
		.children(
			h.strong.children(result.title),
			line.text ? h.p.children(line.text) : null,
			links,
		)
}

export function assistant(ui: UI) {
	const { h, m, data, t, button, run } = ui
	const logo = h.img.attr("src", "/app/icons/icon-192x192.png").attr("alt", "")
	if (!data.signedIn)
		return h.section
			.class("first gate")
			.children(
				logo,
				h.h2.children(
					t("Sign in to use Tilly AI", "Melde dich für Tilly AI an"),
				),
				h.p.children(
					t(
						"Tilly AI needs an account to access your contacts, notes, and reminders.",
						"Tilly AI benötigt ein Konto für den Zugriff auf deine Kontakte, Notizen und Erinnerungen.",
					),
				),
				authButtons(ui),
			)
	if (!data.plus)
		return h.section
			.class("first gate")
			.children(
				logo,
				h.h2.children(t("Chat with Tilly", "Chatte mit Tilly")),
				h.p.children(
					t(
						"With Tilly Plus, you can turn conversations into notes and reminders.",
						"Mit Tilly Plus kannst du aus Gesprächen Notizen und Erinnerungen erstellen.",
					),
				),
				button(
					t("Get Tilly Plus", "Tilly Plus abonnieren"),
					run(Action.Billing()),
					undefined,
					"primary",
				),
			)
	if (!data.chat.length && !data.generating && !data.chatError)
		return h.section
			.key("empty-chat")
			.class("assistant")
			.children(
				h.div
					.class("first")
					.children(
						logo,
						h.h2.children(t("Hi, I'm Tilly", "Hi, ich bin Tilly")),
						h.p.children(
							t(
								"I help you turn conversations into notes and reminders. Share a story, thought, or just chat!",
								"Ich helfe dir, aus Gesprächen Notizen und Erinnerungen zu machen. Erzähl mir, was dich beschäftigt!",
							),
						),
					),
				composer(ui, true),
			)
	const busy = m.busy || data.generating
	return h.section
		.key("chat")
		.class("assistant conversation")
		.onMount(History({}))
		.children(
			h.h1.children(t("Chat with Tilly", "Chatte mit Tilly")),
			h.div
				.attr("role", "log")
				.attr("aria-busy", busy ? "true" : "false")
				.children(
					data.chat.map((line, i) =>
						h.div
							.key(String(i))
							.class(line.user ? "mine" : "reply")
							.children(
								message(ui, line),
								line.choices.map(c =>
									h.button
										.attr("type", "button")
										.prop("disabled", busy || !m.online)
										.on(
											"click",
											run(Action.Answer({ call: line.call, value: c.value })),
										)
										.children(c.label),
								),
							),
					),
				),
			data.chatError
				? h.p.class("error").attr("role", "alert").children(data.chatError)
				: null,
			busy
				? h.div
						.class("responding")
						.attr("role", "status")
						.children(
							logo,
							m.busy
								? t("Sending…", "Wird gesendet…")
								: t("Generating response…", "Antwort wird erstellt…"),
						)
				: h.button
						.class("clear-chat")
						.attr("type", "button")
						.on("click", Message.Confirm({ action: Action.Clear() }))
						.children(icon(h, "trash"), t("Clear chat", "Chat löschen")),
			composer(ui, false),
		)
}
