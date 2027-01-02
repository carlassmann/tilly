import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { Action, Message, type Line } from "./model"
import { QuickSearch } from "./motion"
import { undoTarget } from "./tool-undo"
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
				if (
					!event.repeat &&
					input.value.trim() &&
					form.querySelector("button[type=submit]:enabled")
				) {
					form.requestSubmit()
					input.blur()
				}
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
		const form = node.querySelector<HTMLElement>(".chat-compose")!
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
			`I've had a call with ${name} today. ${name} told me about...`,
			`Ich hatte heute ein Gespräch mit ${name}. ${name} erzählte mir von...`,
		),
		t(
			`Remind me next week to ask ${name} about...`,
			`Erinnere mich nächste Woche daran, ${recent?.name || "jemanden"} zu fragen nach...`,
		),
		!recent
			? t(
					"Add a new person to your journal",
					"Füge eine neue Person zu deinem Journal hinzu",
				)
			: due.length > 1
				? t(
						"Suggest a text for each due reminder today.",
						"Schlage für jede fällige Erinnerung eine Nachricht vor.",
					)
				: person
					? t(
							`Suggest a text for my reminder for ${person.name}.`,
							`Schlage eine Nachricht zu meiner Erinnerung für ${person.name} vor.`,
						)
					: data.entries.some(
								e => e.kind === "reminder" && !e.deleted && ids.has(e.personId),
						  )
						? t(
								`What should I follow up with ${name} about?`,
								`Wobei sollte ich mich bei ${name} melden?`,
							)
						: t(
								`What do you know about ${name}?`,
								`Was weißt du über ${name}?`,
							),
	]
}

function composer(ui: UI, empty: boolean) {
	const { h, m, data, t, run } = ui
	const disabled = m.busy || data.generating || !m.online
	const placeholder = !m.online
		? t(
				"Chat requires internet connection",
				"Chat erfordert Internetverbindung",
			)
		: data.generating
			? t("Generating response...", "Antwort wird erstellt...")
			: empty
				? t("Chat with Tilly", "Mit Tilly chatten")
				: t("Reply to Tilly...", "Tilly antworten...")
	const stop = data.generating || m.busy
	const label = stop
		? t("Stop response generation", "Antwortgenerierung stoppen")
		: t("Send message", "Nachricht senden")
	const glyph = (d: string) =>
		h.svg
			.attrs({
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				"stroke-linejoin": "round",
				"stroke-linecap": "round",
				"aria-hidden": "true",
			})
			.children(h.path.attr("d", d))
	return h.form
		.key("composer")
		.class("chat-compose")
		.onMount(Composer({}))
		.on(
			"submit",
			() =>
				!disabled && m.prompt.trim()
					? run(Action.Send({ text: m.prompt }))
					: undefined,
			{
				preventDefault: true,
			},
		)
		.children(
			h.div.class("composer").children(
				h.textarea
					.onMount(QuickSearch({}))
					.attr("rows", empty ? "2" : "1")
					.attr("aria-label", t("Message to Tilly", "Nachricht an Tilly"))
					.attr(
						"aria-description",
						t(
							"Press Enter to send, Shift+Enter for a new line.",
							"Enter zum Senden, Shift+Enter für eine neue Zeile.",
						),
					)
					.attr("placeholder", placeholder)
					.prop("disabled", disabled)
					.prop("value", m.busy || data.generating ? "" : m.prompt)
					.on("input", ({ value }) => Message.Prompt({ text: value })),
				stop
					? h.button
							.attr("type", "button")
							.attr("aria-label", label)
							.attr("title", label)
							.class("danger")
							.on("click", run(Action.Stop()))
							.children(
								glyph("M6 4v8M10 4v8"),
								h.span.children(t("Stop", "Stopp")),
							)
					: h.button
							.attr("type", "submit")
							.attr("aria-label", label)
							.attr("title", label)
							.class("primary")
							.prop("disabled", disabled)
							.children(
								glyph("M1 7 15 1 9 15 7 9 1 7ZM7 9 15 1"),
								h.span.children(t("Send", "Senden")),
							),
			),
			empty
				? starters(ui).map(text =>
						h.button
							.attr("type", "button")
							.class("starter")
							.prop("disabled", disabled)
							.on("click", Message.Prompt({ text }))
							.children(glyph("M1 5 5 1l4 4M5 1v10q0 3 3 3h7"), text),
					)
				: null,
		)
}

const UsageHint = Mount.make(
	"Chat usage hint",
	{ args: { account: Schema.String } },
	(node: HTMLElement, { account }) =>
		Effect.callback<never>(() => {
			const key = `tilly:chat-hint:${account}`
			node.hidden = localStorage.getItem(key) === "1"
			const button = node.querySelector("button")!
			function dismiss() {
				node.hidden = true
				localStorage.setItem(key, "1")
			}
			button.addEventListener("click", dismiss)
			return Effect.sync(() => button.removeEventListener("click", dismiss))
		}),
)

const Selection = Mount.make("Chat answer", {}, (form: HTMLFormElement) =>
	Effect.callback<never>(() => {
		const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")
		if (!submit) return
		const sync = () => {
			submit.disabled = !form.querySelector("input:checked")
		}
		sync()
		form.addEventListener("change", sync)
		return Effect.sync(() => form.removeEventListener("change", sync))
	}),
)

function confirmation({ h, t, run, m, data }: UI, line: Line) {
	const options = line.choices.filter(c => typeof c.value === "string")
	const yes = line.choices.find(c => c.value === true)
	const no = line.choices.find(c => c.value === false)
	const create = yes?.label === t("Create", "Erstellen")
	const answer = (value: string | boolean) =>
		run(Action.Answer({ call: line.call, value }))
	return h.form
		.key(line.call)
		.class("chat-confirm")
		.onMount(Selection({}))
		.on(
			"submit",
			({ fields }) =>
				options.some(o => o.value === fields.answer)
					? answer(fields.answer)
					: undefined,
			{ preventDefault: true },
		)
		.children(
			h.fieldset
				.prop("disabled", m.busy || data.generating || !m.online)
				.children(
					h.legend.children(
						create ? null : icon(h, "chat"),
						create ? line.text : t("Question", "Frage"),
					),
					create
						? h.small.children(
								t(
									"Tilly wants to create a new person.",
									"Tilly möchte eine neue Person erstellen.",
								),
							)
						: h.p.children(line.text),
					options.length
						? h.div
								.class("chat-options")
								.children(
									options.map(c =>
										h.label.children(
											h.input
												.attr("type", "radio")
												.attr("name", "answer")
												.attr("value", String(c.value))
												.prop("required", true),
											c.label,
										),
									),
								)
						: null,
					h.div.class(create ? "chat-actions create" : "chat-actions").children(
						no
							? h.button
									.attr("type", "button")
									.on("click", answer(false))
									.children(create ? icon(h, "x-lg") : null, no.label)
							: null,
						yes
							? h.button
									.attr("type", "button")
									.class("primary")
									.on("click", answer(true))
									.children(create ? icon(h, "check-lg") : null, yes.label)
							: options.length
								? h.button
										.attr("type", "submit")
										.class("primary")
										.children(t("Submit", "Senden"))
								: null,
					),
				),
		)
}

function message(ui: UI, line: Line) {
	const { h, people, go, t } = ui
	if (line.user) return h.p.children(line.text)
	if (line.choices.length) return confirmation(ui, line)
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
	const content = h.div
		.class("chat-result")
		.children(
			h.strong.children(result.title),
			line.text ? h.p.children(line.text) : null,
			links,
			line.undo && undoTarget(ui.data.entries, line.undo)
				? ui.button(
						t("Undo", "Rückgängig"),
						ui.run(Action.UndoTool({ change: line.undo })),
					)
				: null,
		)
	if (!line.text && !links.length) return content
	const summary =
		line.text.length > 50 ? `${line.text.slice(0, 50)}...` : line.text
	return h.details
		.class("chat-tool")
		.children(
			h.summary.children(
				icon(h, result.reminders ? "bell" : "file-earmark-text"),
				h.span.children(result.title, summary ? `: "${summary}"` : ""),
				icon(h, "chevron-down"),
			),
			content,
		)
}

export function assistant(ui: UI) {
	const { h, m, data, t, button, go } = ui
	const logo = h.img.attr("src", "/app/icons/icon-192x192.png").attr("alt", "")
	if (!data.signedIn)
		return h.section
			.class("first gate assistant-gate")
			.children(
				logo,
				h.h2.children(
					t("Sign in to use Tilly AI", "Melde dich an, um Tilly KI zu nutzen"),
				),
				h.p.children(
					t(
						"Tilly AI needs an account to access your contacts, notes, and reminders.",
						"Die Tilly KI benötigt ein Konto, um auf Kontakte, Notizen und Erinnerungen zuzugreifen.",
					),
				),
				authButtons(ui),
			)
	if (!data.plus)
		return h.section
			.class("first gate assistant-gate")
			.children(
				logo,
				h.h2.children(
					t(
						"Get AI Assistance with Tilly Plus",
						"Erhalte KI Unterstützung mit Tilly Plus",
					),
				),
				h.p.children(
					t(
						"Tilly Agent can turn your thoughts into notes and reminders. It's like talking to your journal! Try free for 30 days.",
						"Der Tilly Agent verwandelt lose Gedanken in Notizen und Erinnerungen. Als würdest du mit deinem Journal sprechen. 30 Tage kostenlos testen.",
					),
				),
				button(
					t("Start Free Trial", "Kostenlos testen"),
					go("settings"),
					undefined,
					"primary",
				),
			)
	const offline = m.online
		? null
		: h.div
				.class("notice")
				.attr("role", "alert")
				.children(
					h.strong.children(t("Chat unavailable", "Chat nicht verfügbar")),
					h.small.children(
						t(
							"Tilly chat requires an internet connection. All other features work offline.",
							"Der Tilly-Chat benötigt eine Internetverbindung. Alle anderen Funktionen funktionieren offline.",
						),
					),
				)
	if (!data.chat.length && !data.generating && !data.chatError)
		return h.section
			.key("empty-chat")
			.class("assistant")
			.children(
				offline,
				h.div
					.class("first")
					.children(
						logo,
						h.h2.children(t("Hi, I'm Tilly", "Hi, ich bin Tilly")),
						h.p.children(
							t(
								"I help you turn conversations into notes and reminders. Share a story, thought, or just chat!",
								"Ich helfe dir, Gespräche in Notizen und Erinnerungen zu verwandeln. Erzähl mir eine Geschichte, einen Gedanken, oder chatte einfach!",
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
			offline,
			h.div
				.attr("role", "log")
				.attr("aria-busy", busy ? "true" : "false")
				.children(
					data.chat.map((line, i) =>
						h.div
							.key(String(i))
							.class(line.user ? "mine" : "reply")
							.children(message(ui, line)),
					),
				),
			data.chatError
				? h.p.class("error").attr("role", "alert").children(data.chatError)
				: null,
			!busy && data.chat.length
				? h.aside
						.class("chat-hint")
						.onMount(UsageHint({ account: data.account }))
						.children(
							h.strong.children(
								t(
									"Save usage with fresh conversations",
									"Spare Kontingent mit neuen Gesprächen",
								),
							),
							h.small.children(
								t(
									"Starting a new conversation helps save your usage budget. Clear your chat to begin fresh.",
									"Ein neues Gespräch spart Kontingent. Lösche den Chat, um neu zu beginnen.",
								),
							),
							h.button
								.attr("type", "button")
								.children(t("Got it", "Verstanden")),
						)
				: null,
			busy
				? h.div
						.class("responding")
						.attr("role", "status")
						.children(
							logo,
							m.busy
								? t("Sending to server...", "Wird an Server gesendet...")
								: t("Generating response...", "Antwort wird erstellt..."),
						)
				: h.button
						.class("clear-chat")
						.attr("type", "button")
						.on("click", Message.Confirm({ action: Action.Clear() }))
						.children(t("Clear Chat", "Chat löschen")),
			composer(ui, false),
		)
}
