import { Effect } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { Action, blank, Message } from "./model"
import { icon, type UI } from "./view"
import "./tour.css"

const Carousel = Mount.make("Tour navigation", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		let controller = new AbortController()
		let { signal } = controller
		function move(direction: "previous" | "next") {
			node.querySelector<HTMLButtonElement>(`.tour-${direction}`)?.click()
		}
		node.addEventListener(
			"click",
			event => {
				if (!(event.target instanceof Element)) return
				const button = event.target.closest(".tour-controls button")
				const current = node.querySelector('[aria-current="step"]')
				if (!button || !current) return
				const back =
					button.compareDocumentPosition(current) &
					Node.DOCUMENT_POSITION_FOLLOWING
				node.style.setProperty("--tour-enter", back ? "-12px" : "12px")
			},
			{ signal, capture: true },
		)
		window.addEventListener(
			"keydown",
			event => {
				if (
					event.defaultPrevented ||
					event.altKey ||
					event.metaKey ||
					event.ctrlKey ||
					document.querySelector("dialog[open]")
				)
					return
				if (event.key === "ArrowRight") move("next")
				if (event.key === "ArrowLeft") move("previous")
			},
			{ signal },
		)
		let start: PointerEvent | undefined
		node.addEventListener(
			"pointerdown",
			event => {
				if (
					!event.isPrimary ||
					event.button !== 0 ||
					!(event.target instanceof Element) ||
					!event.target.closest(".tour-step")
				)
					return
				start = event
			},
			{ signal },
		)
		node.addEventListener(
			"pointermove",
			event => {
				if (start?.pointerId !== event.pointerId) return
				let dx = event.clientX - start.clientX
				if (Math.abs(dx) < 3 && !node.hasPointerCapture(event.pointerId)) return
				if (!node.hasPointerCapture(event.pointerId))
					node.setPointerCapture(event.pointerId)
				node.style.setProperty("--tour-drag", `${dx * 0.2}px`)
			},
			{ signal },
		)
		function reset() {
			start = undefined
			node.style.removeProperty("--tour-drag")
		}
		node.addEventListener(
			"pointerup",
			event => {
				if (start?.pointerId !== event.pointerId) return
				let dx = event.clientX - start.clientX
				reset()
				if (Math.abs(dx) > 50) move(dx < 0 ? "next" : "previous")
			},
			{ signal },
		)
		node.addEventListener("pointercancel", reset, { signal })
		return Effect.sync(() => controller.abort())
	}),
)

export function tour(ui: UI) {
	let { h, m, data, people, t, go, button, run, edit } = ui
	function glyph(name: keyof typeof tourIcons) {
		return h.svg
			.attrs({
				viewBox: "0 0 16 16",
				fill: "currentColor",
				"aria-hidden": "true",
			})
			.children(tourIcons[name].map(d => h.path.attr("d", d)))
	}
	function link(to: string, style: string) {
		return h.a
			.attr("href", `/app/${to}`)
			.class(style)
			.on("click", go(to), { preventDefault: true })
	}
	let logo = h.img.attrs({ src: "/app/icons/icon-192x192.png", alt: "" })
	let skip = link("people", "tour-outline")
		.attr("data-testid", testIds.tour.skipButton)
		.children(glyph("SkipForwardFill"), t("Skip", "Überspringen"))
	if (m.route.page === "welcome") {
		return h.section
			.class("tour")
			.children(
				h.div.children(skip),
				h.div
					.class("tour-intro")
					.children(
						h.h1.class("tour-brand").children(logo, "Tilly"),
						h.p.children(
							t(
								"Welcome to your relationship journal!",
								"Willkommen in deinem Beziehungsjournal!",
							),
						),
						h.div
							.class("tour-actions")
							.children(
								link("tour", "primary").children(
									glyph("LightbulbFill"),
									t("Take the Tour", "Tour starten"),
								),
								data.signedIn
									? null
									: button(
											"",
											run(Action.SignIn()),
											undefined,
											"tour-secondary",
										).children(glyph("PersonCircle"), t("Sign In", "Anmelden")),
							),
					),
			)
	}

	let person = m.route.id ? people.find(p => p.id === m.route.id) : people.at(0)
	let create = (first: boolean) =>
		button(
			"",
			edit(blank("person", "", m.today)),
			undefined,
			"primary",
		).children(
			first ? icon(h, "people-fill") : glyph("PersonPlusFill"),
			t("Add Person", "Person hinzufügen"),
		)
	let steps = [
		{
			glyph: glyph("Stars"),
			title: "Tilly",
			body: t(
				"Tilly is a pragmatic relationship journal. Built to help you remember what's important and reach out.",
				"Tilly ist ein pragmatisches Beziehungsjournal. Entwickelt, um dir zu helfen, dich an das Wichtige zu erinnern und Kontakt aufzunehmen.",
			),
			action: null,
		},
		{
			glyph: icon(h, "people-fill"),
			title: t(
				"Each Person has their own space",
				"Jede Person hat ihren eigenen Bereich",
			),
			body: t(
				"Tilly organizes your journal by person. Get started by adding someone important.",
				"Tilly organisiert dein Journal nach Personen. Beginne, indem du jemand Wichtiges hinzufügst.",
			),
			action: create(true),
		},
		{
			glyph: icon(h, "file-earmark-text"),
			title: t(
				"Notes for what to remember",
				"Notizen für das, woran man sich erinnern möchte",
			),
			body: t(
				"Notes are where you journal what you want to remember about someone.",
				"Notizen sind der Ort, an dem du aufschreibst, woran du dich über jemanden erinnern möchtest.",
			),
			action: person
				? button(
						"",
						edit(blank("note", person.id, m.today)),
						undefined,
						"primary",
					).children(
						icon(h, "file-earmark-text"),
						t(
							`Add note to ${person.name}`,
							`Notiz für ${person.name} hinzufügen`,
						),
					)
				: create(false),
		},
		{
			glyph: icon(h, "bell-fill"),
			title: t(
				"Reminders to reach out",
				"Erinnerungen, um Kontakt aufzunehmen",
			),
			body: t(
				"Reminders help you stay connected and remember to reach out.",
				"Erinnerungen helfen dir, in Kontakt zu bleiben und daran zu denken, dich zu melden.",
			),
			action: person
				? button(
						"",
						edit(blank("reminder", person.id, m.today)),
						undefined,
						"primary",
					).children(
						icon(h, "bell-fill"),
						t(
							`Add reminder for ${person.name}`,
							`Erinnerung für ${person.name} hinzufügen`,
						),
					)
				: create(false),
		},
		{
			glyph: icon(h, "gear-fill"),
			title: t(
				"Finish your Setup in the Settings",
				"Einrichtung in den Einstellungen abschließen",
			),
			body: h.ul.children(
				[
					t(
						"Sign up to back up and sync your data",
						"Melde dich an, um deine Daten zu sichern und zu synchronisieren",
					),
					t("Enable Push Notifications", "Push-Benachrichtigungen aktivieren"),
					t(
						"Get Tilly Plus to have AI assist you",
						"Hole dir Tilly Plus, um KI-Unterstützung zu erhalten",
					),
				].map(item =>
					h.li.children(icon(h, "check-circle-fill"), h.p.children(item)),
				),
			),
			action: button(
				t("Let's go", "Los geht's"),
				go("settings"),
				undefined,
				"primary",
			),
		},
	]
	let number = m.route.step ?? 1
	let current =
		Number.isInteger(number) && number >= 1 && number <= steps.length
			? number
			: 1
	let step = steps[current - 1]
	function navigate(to: number) {
		let params = new URLSearchParams({ step: String(to) })
		if (person) params.set("person", person.id)
		return Message.Go({ to: `/app/tour?${params}`, replace: true })
	}
	return h.section
		.class("tour")
		.onMount(Carousel({}))
		.children(
			h.div
				.class("tour-top")
				.children(
					h.h1.children(link("", "tour-brand").children(logo, "Tilly")),
					skip,
				),
			h.div.attr("aria-live", "polite").children(
				h.div
					.key(String(current))
					.class("tour-step")
					.children(
						h.div.class("tour-glyph").children(step.glyph),
						h.h2.children(step.title),
						typeof step.body === "string" ? h.p.children(step.body) : step.body,
						step.action,
					),
			),
			h.div.class("tour-controls").children(
				current > 1
					? button(
							"",
							navigate(current - 1),
							undefined,
							"tour-previous tour-outline",
						).children(glyph("ChevronLeft"), t("Previous", "Zurück"))
					: null,
				h.div.class("tour-dots").children(
					steps.map(({ title }, i) =>
						h.button
							.key(String(i))
							.attr("type", "button")
							.attr(
								"aria-label",
								t(`Step ${i + 1}: ${title}`, `Schritt ${i + 1}: ${title}`),
							)
							.attr("aria-current", current === i + 1 ? "step" : undefined)
							.on("click", navigate(i + 1))
							.children(h.span),
					),
				),
				current < steps.length
					? button(
							"",
							navigate(current + 1),
							undefined,
							"tour-next primary",
						).children(t("Next", "Weiter"), glyph("ChevronRight"))
					: null,
			),
		)
}

/* Bootstrap Icons (MIT), via react-bootstrap-icons. See icons.LICENSE. */
const tourIcons = {
	ChevronLeft: [
		"M11.354 1.646a.5.5 0 0 1 0 .708L5.707 8l5.647 5.646a.5.5 0 0 1-.708.708l-6-6a.5.5 0 0 1 0-.708l6-6a.5.5 0 0 1 .708 0",
	],
	ChevronRight: [
		"M4.646 1.646a.5.5 0 0 1 .708 0l6 6a.5.5 0 0 1 0 .708l-6 6a.5.5 0 0 1-.708-.708L10.293 8 4.646 2.354a.5.5 0 0 1 0-.708",
	],
	Stars: [
		"M7.657 6.247c.11-.33.576-.33.686 0l.645 1.937a2.89 2.89 0 0 0 1.829 1.828l1.936.645c.33.11.33.576 0 .686l-1.937.645a2.89 2.89 0 0 0-1.828 1.829l-.645 1.936a.361.361 0 0 1-.686 0l-.645-1.937a2.89 2.89 0 0 0-1.828-1.828l-1.937-.645a.361.361 0 0 1 0-.686l1.937-.645a2.89 2.89 0 0 0 1.828-1.828zM3.794 1.148a.217.217 0 0 1 .412 0l.387 1.162c.173.518.579.924 1.097 1.097l1.162.387a.217.217 0 0 1 0 .412l-1.162.387A1.73 1.73 0 0 0 4.593 5.69l-.387 1.162a.217.217 0 0 1-.412 0L3.407 5.69A1.73 1.73 0 0 0 2.31 4.593l-1.162-.387a.217.217 0 0 1 0-.412l1.162-.387A1.73 1.73 0 0 0 3.407 2.31zM10.863.099a.145.145 0 0 1 .274 0l.258.774c.115.346.386.617.732.732l.774.258a.145.145 0 0 1 0 .274l-.774.258a1.16 1.16 0 0 0-.732.732l-.258.774a.145.145 0 0 1-.274 0l-.258-.774a1.16 1.16 0 0 0-.732-.732L9.1 2.137a.145.145 0 0 1 0-.274l.774-.258c.346-.115.617-.386.732-.732z",
	],
	LightbulbFill: [
		"M2 6a6 6 0 1 1 10.174 4.31c-.203.196-.359.4-.453.619l-.762 1.769A.5.5 0 0 1 10.5 13h-5a.5.5 0 0 1-.46-.302l-.761-1.77a2 2 0 0 0-.453-.618A5.98 5.98 0 0 1 2 6m3 8.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1l-.224.447a1 1 0 0 1-.894.553H6.618a1 1 0 0 1-.894-.553L5.5 15a.5.5 0 0 1-.5-.5",
	],
	PersonCircle: [
		"M11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
		"M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8m8-7a7 7 0 0 0-5.468 11.37C3.242 11.226 4.805 10 8 10s4.757 1.225 5.468 2.37A7 7 0 0 0 8 1",
	],
	SkipForwardFill: [
		"M15.5 3.5a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-1 0V8.753l-6.267 3.636c-.54.313-1.233-.066-1.233-.697v-2.94l-6.267 3.636C.693 12.703 0 12.324 0 11.693V4.308c0-.63.693-1.01 1.233-.696L7.5 7.248v-2.94c0-.63.693-1.01 1.233-.696L15 7.248V4a.5.5 0 0 1 .5-.5",
	],
	PersonPlusFill: [
		"M1 14s-1 0-1-1 1-4 6-4 6 3 6 4-1 1-1 1zm5-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
		"M13.5 5a.5.5 0 0 1 .5.5V7h1.5a.5.5 0 0 1 0 1H14v1.5a.5.5 0 0 1-1 0V8h-1.5a.5.5 0 0 1 0-1H13V5.5a.5.5 0 0 1 .5-.5",
	],
}
