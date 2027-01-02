import { Effect } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { Action, blank } from "./model"
import { icon, type UI } from "./view"
import "./tour.css"

const Carousel = Mount.make("Tour navigation", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		let controller = new AbortController()
		let { signal } = controller
		function move(direction: "previous" | "next") {
			node.querySelector<HTMLButtonElement>(`.tour-${direction}`)?.click()
		}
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
					(event.target instanceof Element && event.target.closest("button"))
				)
					return
				start = event
				node.setPointerCapture(event.pointerId)
			},
			{ signal },
		)
		node.addEventListener(
			"pointerup",
			event => {
				if (start?.pointerId !== event.pointerId) return
				let dx = event.clientX - start.clientX
				let dy = event.clientY - start.clientY
				start = undefined
				if (Math.abs(dx) > Math.max(50, Math.abs(dy)))
					move(dx < 0 ? "next" : "previous")
			},
			{ signal },
		)
		node.addEventListener(
			"pointercancel",
			() => {
				start = undefined
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

export function tour(ui: UI) {
	let { h, m, data, people, t, go, button, run, edit, add } = ui
	let logo = h.img.attrs({ src: "/app/icons/icon-192x192.png", alt: "" })
	let skip = button(
		t("Skip", "Überspringen"),
		go("people"),
		testIds.tour.skipButton,
		"tour-outline",
	)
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
								button(
									t("Take the Tour", "Tour starten"),
									go("tour"),
									undefined,
									"primary",
								),
								data.signedIn
									? null
									: button(
											t("Sign In", "Anmelden"),
											run(Action.SignIn()),
											undefined,
											"tour-secondary",
										),
							),
					),
			)
	}

	let person = m.route.id ? people.find(p => p.id === m.route.id) : people.at(0)
	let create = button(
		add.person,
		edit(blank("person", "", m.today)),
		undefined,
		"primary",
	)
	let steps = [
		{
			glyph: h.span.attr("aria-hidden", "true").children("✦"),
			title: "Tilly",
			body: t(
				"Tilly is a relationship journal. It helps you remember what matters to the people you care about and when to reach out.",
				"Tilly ist dein Beziehungsjournal. Es hilft dir, dir zu merken, was deinen Liebsten wichtig ist und wann du dich melden möchtest.",
			),
			action: null,
		},
		{
			glyph: icon(h, "people-fill"),
			title: t(
				"Each person has their own space",
				"Jede Person hat ihren eigenen Bereich",
			),
			body: t(
				"Tilly organizes your journal by person. Start by adding someone important to you.",
				"Tilly ordnet dein Journal nach Personen. Füge zuerst jemanden hinzu, der dir wichtig ist.",
			),
			action: create,
		},
		{
			glyph: icon(h, "file-earmark-text"),
			title: t(
				"Notes for what you want to remember",
				"Notizen für das, was du dir merken möchtest",
			),
			body: t(
				"Write down something from your last conversation that you’d like to ask about next time.",
				"Was möchtest du beim nächsten Mal nachfragen? Halte es nach dem Gespräch in einer Notiz fest.",
			),
			action: person
				? button(
						t(
							`Add note to ${person.name}`,
							`Notiz für ${person.name} hinzufügen`,
						),
						edit(blank("note", person.id, m.today)),
						undefined,
						"primary",
					)
				: create,
		},
		{
			glyph: icon(h, "bell-fill"),
			title: t(
				"Reminders to reach out",
				"Erinnerungen, um in Kontakt zu bleiben",
			),
			body: t(
				"Pick a day to get back in touch. You can also set a reminder to repeat, like a call every month.",
				"Wähle einen Tag, an dem du dich melden möchtest. Du kannst die Erinnerung auch wiederholen, etwa für einen monatlichen Anruf.",
			),
			action: person
				? button(
						t(
							`Add reminder for ${person.name}`,
							`Erinnerung für ${person.name} hinzufügen`,
						),
						edit(blank("reminder", person.id, m.today)),
						undefined,
						"primary",
					)
				: create,
		},
		{
			glyph: icon(h, "gear-fill"),
			title: t(
				"Finish setup in Settings",
				"Einrichtung in den Einstellungen abschließen",
			),
			body: h.ul.children(
				[
					t(
						"Sign up to back up and sync your data",
						"Melde dich an, um deine Daten zu sichern und zu synchronisieren",
					),
					t("Enable push notifications", "Aktiviere Push-Benachrichtigungen"),
					t(
						"Get AI assistance with Tilly Plus",
						"Nutze den KI-Assistenten mit Tilly Plus",
					),
				].map(item => h.li.children(icon(h, "check-lg"), item)),
			),
			action: button(
				t("Let’s go", "Los geht’s"),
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
		return go(`tour?${params}`)
	}
	return h.section
		.class("tour")
		.onMount(Carousel({}))
		.children(
			h.div
				.class("tour-top")
				.children(
					h.h1.children(
						h.button
							.class("tour-brand")
							.attr("type", "button")
							.on("click", go(""))
							.children(logo, "Tilly"),
					),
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
							t("Previous", "Zurück"),
							navigate(current - 1),
							undefined,
							"tour-previous tour-outline",
						)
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
							t("Next", "Weiter"),
							navigate(current + 1),
							undefined,
							"tour-next primary",
						)
					: null,
			),
		)
}
