import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { Action } from "./model"
import { icon, type UI } from "./view"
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
			const timer = hint
				? window.setTimeout(() => node.classList.add("shown"), 2000)
				: undefined
			const direct = dialog.querySelector<HTMLElement>(".pwa-direct")!
			const manual = dialog.querySelector<HTMLElement>(".pwa-manual")!
			const showSteps = () => {
				direct.hidden = !prompt
				manual.hidden = !!prompt
			}
			window.addEventListener("beforeinstallprompt", showSteps, { signal })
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
				() => {
					showSteps()
					dialog.showModal()
				},
				{ signal },
			)
			for (const close of dialog.querySelectorAll(".pwa-close"))
				close.addEventListener(
					"click",
					() => {
						dialog.close()
						if (hint) {
							localStorage.setItem(dismissed, "1")
							refresh()
						}
					},
					{ signal },
				)
			direct.querySelector("button")!.addEventListener(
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
						} catch {
							// The browser may have withdrawn the prompt. Show manual steps.
						}
					}
					if (!signal.aborted) showSteps()
				},
				{ signal },
			)
			return Effect.sync(() => {
				controller.abort()
				window.clearTimeout(timer)
				dialog.close()
			})
		}),
)

function install({ h, t }: UI, hint: boolean) {
	const title = t("Install Tilly", "Tilly installieren")
	const agent = navigator.userAgent
	const ios =
		/iPhone|iPad|iPod/.test(agent) ||
		(/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
	const mobile = ios || /Android|Mobile/.test(agent)
	const desktop = t(
		"Install Tilly as an app for a cleaner interface and quick access.",
		"Installiere Tilly als App für eine übersichtlichere Oberfläche und schnellen Zugriff.",
	)
	const description = mobile
		? t(
				"Install Tilly as an app for faster access and push notifications.",
				"Installiere Tilly als App für schnelleren Zugriff und Push-Benachrichtigungen.",
			)
		: desktop
	const installButton = h.button
		.attr("type", "button")
		.class("primary pwa-install")
		.children(
			hint
				? t("Install", "Installieren")
				: t("Install App", "App installieren"),
		)
	return h.div
		.class(hint ? "pwa-hint" : "settings-section pwa-settings")
		.attr("hidden", "")
		.onMount(Install({ hint }))
		.children(
			hint
				? h.div.children(
						h.strong.children(title),
						h.small.children(description),
					)
				: h.div.children(
						h.h2.children(t("App Installation", "App-Installation")),
						h.small.children(
							mobile
								? t(
										"Get the best experience with push notifications and faster access.",
										"Nutze Push-Benachrichtigungen und schnelleren Zugriff.",
									)
								: desktop,
						),
					),
			hint
				? h.button
						.attr("type", "button")
						.class("pwa-dismiss")
						.children(t("Maybe Later", "Vielleicht später"))
				: null,
			hint
				? installButton
				: h.div.children(
						installButton,
						h.small
							.class("pwa-caption")
							.children(
								mobile
									? t(
											"Add Tilly to your home screen for faster access. Push notifications require signing in.",
											"Füge Tilly zum Startbildschirm hinzu. Für Push-Benachrichtigungen musst du dich anmelden.",
										)
									: t(
											"Install Tilly as an app to remove browser UI and launch it like any other app.",
											"Installiere Tilly als App ohne Browseroberfläche und starte sie wie jede andere App.",
										),
							),
					),
			h.dialog
				.class("settings-dialog pwa-guide")
				.attr("closedby", "any")
				.attr("aria-label", title)
				.children(
					h.h2.children(title),
					h.button
						.class("dialog-close pwa-close")
						.attrs({ type: "button", "aria-label": t("Close", "Schließen") })
						.children(icon(h, "x-lg")),
					h.small.children(description),
					h.div
						.class("pwa-direct")
						.children(
							h.p.children(
								t(
									"Install Tilly directly from your browser for a cleaner experience.",
									"Installiere Tilly direkt aus deinem Browser.",
								),
							),
							h.button
								.class("primary")
								.attr("type", "button")
								.children(t("Install Now", "Jetzt installieren")),
						),
					h.div
						.class("pwa-manual")
						.children(
							mobile
								? [
										h.p.children(
											ios
												? t(
														"To install Tilly as a progressive web app on your iPhone or iPad:",
														"So installierst du Tilly auf deinem iPhone oder iPad:",
													)
												: t(
														"To install Tilly as a progressive web app on your Android device:",
														"So installierst du Tilly auf deinem Android-Gerät:",
													),
										),
										h.ol.children(
											h.li.children(
												ios
													? t(
															"Tap the Share button at the bottom of Safari",
															"Tippe unten in Safari auf „Teilen“",
														)
													: t(
															"Tap the menu (⋮) or share button in your browser",
															"Tippe im Browser auf Menü (⋮) oder Teilen",
														),
											),
											h.li.children(
												ios
													? t(
															'Scroll down and tap "Add to Home Screen"',
															"Scrolle nach unten und tippe auf „Zum Home-Bildschirm“",
														)
													: t(
															'Select "Add to Home screen" or "Install app"',
															"Wähle „Zum Startbildschirm hinzufügen“ oder „App installieren“",
														),
											),
											h.li.children(
												ios
													? t('Tap "Add" to confirm', "Tippe auf „Hinzufügen“")
													: t(
															'Tap "Add" or "Install" to confirm',
															"Tippe auf „Hinzufügen“ oder „Installieren“",
														),
											),
										),
										ios
											? h.small
													.class("settings-alert")
													.children(
														t(
															"Note: On iOS, installation is only available through the Safari browser.",
															"Hinweis: Unter iOS ist die Installation nur in Safari möglich.",
														),
													)
											: null,
									]
								: [
										h.p.children(
											t(
												"To install Tilly as a progressive web app on desktop:",
												"So installierst du Tilly als Progressive Web App auf dem Desktop:",
											),
										),
										h.strong.children("Chrome/Edge:"),
										h.p.children(
											t(
												"Look for the install button in the address bar",
												"Suche in der Adressleiste nach dem Installationssymbol",
											),
										),
										h.strong.children("Safari (Mac):"),
										h.p.children(
											t(
												"Click … Share → Add to Dock",
												"Klicke auf … Teilen → Zum Dock hinzufügen",
											),
										),
										h.strong.children("Firefox:"),
										h.p.children(
											t(
												"Installation support varies",
												"Die Unterstützung für die Installation variiert",
											),
										),
									],
						),
					h.div
						.class("pwa-footer")
						.children(
							h.button
								.class("pwa-close")
								.attr("type", "button")
								.children(t("Maybe Later", "Vielleicht später")),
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
			const label = button.textContent
			let timer: number | undefined
			button.addEventListener(
				"click",
				async () => {
					button.disabled = true
					window.clearTimeout(timer)
					result.textContent = ""
					button.textContent = de ? "Suche läuft..." : "Checking..."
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
									? "Nach Updates gesucht"
									: "Checked for updates"
					} catch {
						result.textContent = de
							? "Suche fehlgeschlagen. Versuche es erneut."
							: "Could not check for updates. Try again."
					} finally {
						button.disabled = false
						button.textContent = label
						if (!controller.signal.aborted)
							timer = window.setTimeout(() => {
								result.textContent = ""
							}, 4000)
					}
				},
				{ signal: controller.signal },
			)
			return Effect.sync(() => {
				controller.abort()
				window.clearTimeout(timer)
			})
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
						h.h2.children("App"),
						h.small.children(
							m.updateReady
								? t(
										"Save your changes before updating. Tilly will reload.",
										"Speichere deine Änderungen vor dem Update. Tilly wird neu geladen.",
									)
								: t(
										"Check for updates and manage app settings.",
										"Suche nach Updates und verwalte App-Einstellungen.",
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
											.children(t("Check for Updates", "Nach Updates suchen")),
										h.small.class("update-result").attr("role", "status"),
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
