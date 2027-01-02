import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { Action } from "./model"
import type { UI } from "./view"
import "./pwa.css"

interface InstallPrompt extends Event {
	prompt(): Promise<void>
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const dismissed = "tilly:install-hint-dismissed"
let prompt: InstallPrompt | undefined
let installed = false
let postponed = false

// Capture the one-shot browser prompt even while opening a large account.
export const captureInstall = Effect.acquireRelease(
	Effect.sync(() => {
		const controller = new AbortController()
		const { signal } = controller
		window.addEventListener(
			"beforeinstallprompt",
			event => {
				event.preventDefault()
				prompt = event as InstallPrompt
			},
			{ signal },
		)
		window.addEventListener(
			"appinstalled",
			() => {
				installed = true
				prompt = undefined
			},
			{ signal },
		)
		return controller
	}),
	controller => Effect.sync(() => controller.abort()),
)

const BrowserStatus = Mount.make("Browser status", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		let timer: number | undefined
		const sw = navigator.serviceWorker
		if (sw && !sw.controller) {
			sw.addEventListener(
				"controllerchange",
				() => {
					const ready = node.querySelector<HTMLElement>(".pwa-ready")
					if (!ready || !sw.controller) return
					ready.hidden = false
					timer = window.setTimeout(() => {
						ready.hidden = true
					}, 4000)
				},
				{ once: true, signal },
			)
		}
		return Effect.sync(() => {
			controller.abort()
			window.clearTimeout(timer)
		})
	}),
)

const Install = Mount.make(
	"Install Tilly",
	{ args: { hint: Schema.Boolean } },
	(node: HTMLElement, { hint }) =>
		Effect.callback<never>(() => {
			const controller = new AbortController()
			const { signal } = controller
			const standalone = matchMedia("(display-mode: standalone)")
			const ios = navigator as Navigator & { standalone?: boolean }
			const dialog = node.querySelector("dialog")!
			const refresh = () => {
				node.hidden =
					installed ||
					standalone.matches ||
					!!ios.standalone ||
					(hint && localStorage.getItem(dismissed) === "1")
				if (node.hidden && dialog.open) dialog.close()
			}
			refresh()
			standalone.addEventListener("change", refresh, { signal })
			window.addEventListener(
				"appinstalled",
				() => {
					installed = true
					refresh()
				},
				{ signal },
			)
			node.querySelector(".pwa-dismiss")?.addEventListener(
				"click",
				() => {
					localStorage.setItem(dismissed, "1")
					refresh()
				},
				{ signal },
			)
			node.querySelector(".pwa-install")!.addEventListener(
				"click",
				async () => {
					const request = prompt
					if (request) {
						prompt = undefined
						try {
							await request.prompt()
							if ((await request.userChoice).outcome === "accepted") {
								installed = true
								refresh()
							}
							return
						} catch {
							// The browser may have withdrawn the prompt. Show manual steps.
						}
					}
					if (!signal.aborted) dialog.showModal()
				},
				{ signal },
			)
			return Effect.sync(() => {
				controller.abort()
				dialog.close()
			})
		}),
)

function install({ h, t }: UI, hint: boolean) {
	const title = t("Install Tilly", "Tilly installieren")
	const agent = navigator.userAgent
	const instructions =
		/iPhone|iPad|iPod/.test(agent) ||
		(/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
			? t(
					"Open Tilly in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.",
					"Öffne Tilly in Safari. Tippe auf Teilen und dann auf „Zum Home-Bildschirm“. Aktiviere „Als Web-App öffnen“, falls verfügbar, und tippe auf „Hinzufügen“.",
				)
			: /Android/.test(agent)
				? t(
						"Open Tilly in Chrome. Tap ⋮, choose Add to Home screen, then Install.",
						"Öffne Tilly in Chrome. Tippe auf ⋮, dann auf „Zum Startbildschirm hinzufügen“ und „Installieren“.",
					)
				: t(
						"In Chrome or Edge, click the install icon in the address bar. In Safari on Mac, choose File → Add to Dock.",
						"Klicke in Chrome oder Edge auf das Installationssymbol in der Adressleiste. Wähle in Safari auf dem Mac „Ablage → Zum Dock hinzufügen“.",
					)
	return h.div
		.class(hint ? "pwa-hint" : "settings-section pwa-settings")
		.attr("hidden", "")
		.onMount(Install({ hint }))
		.children(
			hint
				? h.small.children(
						t(
							"Add Tilly to your home screen.",
							"Füge Tilly zum Startbildschirm hinzu.",
						),
					)
				: h.div.children(
						h.h2.children(title),
						h.small.children(
							t(
								"Open Tilly in its own window, even offline.",
								"Öffne Tilly in einem eigenen Fenster, auch offline.",
							),
						),
					),
			hint
				? h.button
						.attr("type", "button")
						.class("pwa-dismiss")
						.children(t("Later", "Später"))
				: null,
			h.button
				.attr("type", "button")
				.class("primary pwa-install")
				.children(title),
			h.dialog
				.class("pwa-guide")
				.attr("aria-label", title)
				.children(
					h.h2.children(title),
					h.p.children(instructions),
					h.form
						.attr("method", "dialog")
						.children(
							h.button
								.attr("type", "submit")
								.class("primary")
								.children(t("Close", "Schließen")),
						),
				),
		)
}

const Check = Mount.make(
	"Check for updates",
	{ args: { de: Schema.Boolean } },
	(node: HTMLElement, { de }) =>
		Effect.callback<never>(() => {
			const controller = new AbortController()
			const button = node.querySelector("button")!
			const result = node.querySelector("small")!
			button.addEventListener(
				"click",
				async () => {
					button.disabled = true
					result.textContent = de
						? "Suche nach Updates …"
						: "Checking for updates…"
					try {
						const registration =
							await navigator.serviceWorker?.getRegistration()
						if (!registration) {
							result.textContent = de
								? "Updates sind hier nicht verfügbar."
								: "Updates are unavailable here."
							return
						}
						await registration.update()
						result.textContent =
							registration.waiting || registration.installing
								? de
									? "Update gefunden."
									: "Update found."
								: de
									? "Tilly ist aktuell."
									: "Tilly is up to date."
					} catch {
						result.textContent = de
							? "Suche fehlgeschlagen. Versuche es erneut."
							: "Could not check for updates. Try again."
					} finally {
						button.disabled = false
					}
				},
				{ signal: controller.signal },
			)
			return Effect.sync(() => controller.abort())
		}),
)

export function installSettings(ui: UI) {
	const { h, t, data, m, button, run } = ui
	return h.div
		.class("pwa")
		.children(
			install(ui, false),
			h.div
				.class("settings-section pwa-settings")
				.children(
					h.div.children(
						h.h2.children(t("App updates", "App-Updates")),
						h.small.children(
							m.updateReady
								? t(
										"Save your changes before updating. Tilly will reload.",
										"Speichere deine Änderungen vor dem Update. Tilly wird neu geladen.",
									)
								: t(
										"Check for a new version of Tilly.",
										"Prüfe, ob es eine neue Version von Tilly gibt.",
									),
						),
					),
					m.updateReady
						? button(
								t("Update", "Aktualisieren"),
								run(Action.Upgrade()),
								undefined,
								"primary",
							)
						: m.online
							? h.div
									.onMount(Check({ de: data.locale === "de" }))
									.children(
										h.button
											.attr("type", "button")
											.children(t("Check for updates", "Nach Updates suchen")),
										h.small.attr("role", "status"),
									)
							: h.small.children(
									t(
										"Connect to check for updates.",
										"Verbinde dich mit dem Internet, um nach Updates zu suchen.",
									),
								),
				),
		)
}

const Later = Mount.make("Postpone update", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		node.hidden = postponed
		const later = node.querySelector(".pwa-dismiss")!
		const defer = () => {
			postponed = true
			node.hidden = true
		}
		later.addEventListener("click", defer)
		return Effect.sync(() => later.removeEventListener("click", defer))
	}),
)

export function status(ui: UI) {
	const { h, m, t, button, run } = ui
	return h.div
		.class("pwa")
		.onMount(BrowserStatus({}))
		.children(
			h.small
				.class("pwa-ready")
				.attr("hidden", "")
				.attr("role", "status")
				.children(t("Ready to work offline", "Tilly ist offline verfügbar")),
			!m.online
				? h.details
						.class("pwa-offline")
						.children(
							h.summary.children("Offline"),
							h.small.children(
								t(
									"You can edit people, notes and reminders on this device. Sign-in, sync and Tilly AI need an internet connection.",
									"Du kannst Personen, Notizen und Erinnerungen auf diesem Gerät bearbeiten. Anmeldung, Synchronisierung und Tilly AI brauchen eine Internetverbindung.",
								),
							),
						)
				: null,
			m.updateReady && m.route.page !== "settings"
				? h.div
						.class("pwa-update")
						.onMount(Later({}))
						.children(
							h.small.children(
								t(
									"Update available. Tilly will reload.",
									"Update verfügbar. Tilly wird neu geladen.",
								),
							),
							h.button
								.attr("type", "button")
								.class("pwa-dismiss")
								.children(t("Later", "Später")),
							button(
								t("Update", "Aktualisieren"),
								run(Action.Upgrade()),
								undefined,
								"primary",
							),
						)
				: null,
			m.online &&
				m.route.page === "people" &&
				!m.updateReady &&
				!m.draft &&
				!m.list &&
				!m.confirm
				? install(ui, true)
				: null,
		)
}
