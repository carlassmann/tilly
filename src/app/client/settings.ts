import { Effect } from "effect"
import { Mount } from "effect/ui"
import { installSettings } from "./pwa"
import {
	PUBLIC_SYNTWIN_ENABLED,
	PUBLIC_SYNTWIN_ROOM_ID,
} from "#shared/public-env"
import { Action, Message } from "./model"
import { authButtons, icon, type UI } from "./view"
import "./settings.css"

function sectionHeading(h: UI["h"]) {
	return (title: string, description: string) =>
		h.div.children(h.h2.children(title), h.small.children(description))
}

export function settings(ui: UI) {
	const { h, m, data, t, button, run } = ui
	const heading = sectionHeading(h)
	const link = (href: string, text: string, path?: string) =>
		h.a.attrs({ href, target: "_blank", rel: "noopener noreferrer" }).children(
			path
				? h.svg
						.attrs({
							viewBox: "0 0 24 24",
							stroke: "currentColor",
							fill: "none",
							"stroke-width": "1.5",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
							"aria-hidden": "true",
						})
						.children(h.path.attr("d", path))
				: null,
			text,
		)
	const twin = PUBLIC_SYNTWIN_ENABLED && PUBLIC_SYNTWIN_ROOM_ID
	const home = `/${data.locale}/`
	const github = "https://github.com/carlassmann/tilly"
	return h.section.class("settings").children(
		h.h1.children(t("Settings", "Einstellungen")),
		h.section
			.class("settings-section")
			.attr("data-syntwin-hidden", "")
			.children(
				heading(
					t("Account", "Konto"),
					data.signedIn
						? t(
								"Manage your account and subscription.",
								"Verwalte dein Konto und dein Abo.",
							)
						: !m.online
							? t(
									"Sign in requires an internet connection to access account and subscription features.",
									"Zum Anmelden und Verwalten deines Kontos und Abos brauchst du eine Internetverbindung.",
								)
							: t(
									"Sign in to sync your data, manage your account, and access subscription features.",
									"Melde dich an, um deine Daten zu synchronisieren, dein Konto zu verwalten und Abofunktionen zu nutzen.",
								),
				),
				h.fieldset.prop("disabled", !m.online).children(
					h.strong.children("Status"),
					h.small.children(
						data.signedIn
							? t("Signed in", "Angemeldet")
							: t("Not signed in", "Nicht angemeldet"),
					),
					data.signedIn
						? [
								h.div
									.class("settings-actions")
									.children(
										button(
											t("Manage Account", "Konto verwalten"),
											run(Action.Account()),
										),
										button(
											t("Sign out", "Abmelden"),
											Message.Confirm({ action: Action.SignOut() }),
										),
									),
								h.strong.children("Plan"),
								h.small.children(
									data.plus ? "Tilly Plus" : t("Free", "Kostenlos"),
								),
								button(
									t("Manage Subscription", "Abo verwalten"),
									run(Action.Billing()),
								),
							]
						: authButtons(ui),
					!m.online
						? h.small
								.class("settings-alert danger")
								.attr("role", "alert")
								.children(
									h.strong.children(
										t(
											"Account features require internet connection",
											"Kontofunktionen erfordern eine Internetverbindung",
										),
									),
									t(
										"Please connect to the internet to sign in or manage your account.",
										"Zum Anmelden oder Verwalten deines Kontos brauchst du eine Internetverbindung.",
									),
								)
						: null,
				),
			),
		preferences(ui),
		data.signedIn && data.plus
			? h.section
					.class("settings-section")
					.children(
						heading(
							t("AI Assistant", "KI-Assistent"),
							t(
								"Clear your chat history to start a new conversation.",
								"Lösche den Chatverlauf, um ein neues Gespräch zu beginnen.",
							),
						),
						h.div
							.attr("data-syntwin-readonly", "")
							.children(
								button(
									t("Reset Chat", "Chat zurücksetzen"),
									Message.Confirm({ action: Action.Clear() }),
								),
							),
					)
			: null,
		installSettings(ui),
		h.section.class("settings-section").children(
			heading(
				t("Your Data", "Deine Daten"),
				t(
					"Export, import, or manage your relationship notes.",
					"Exportiere, importiere oder verwalte deine Beziehungsnotizen.",
				),
			),
			h.div
				.class("settings-data")
				.attr("data-syntwin-readonly", "")
				.children(
					h.strong.children(t("Export Data", "Daten exportieren")),
					h.small.children(
						t(
							"Download all your relationship notes and details as JSON",
							"Lade alle Beziehungsnotizen und Details als JSON herunter",
						),
					),
					backupDialog(ui, false),
					h.strong.children(t("Import Data", "Daten importieren")),
					h.small.children(
						t(
							"Upload a JSON file to restore your relationship notes",
							"Lade eine JSON-Datei hoch, um deine Beziehungsnotizen wiederherzustellen",
						),
					),
					backupDialog(ui, true),
					h.strong
						.class("danger")
						.children(t("Delete All Your Data", "Alle deine Daten löschen")),
					h.small.children(
						t(
							"Permanently delete all your data for this account. This action cannot be undone. We recommend exporting your data first so you can import it later.",
							"Personen, Notizen, Erinnerungen und Chats werden endgültig gelöscht. Lade vorher eine Sicherung herunter. Chats sind darin nicht enthalten.",
						),
					),
					button(
						t("Delete All Data", "Alle Daten löschen"),
						Message.Confirm({ action: Action.Erase() }),
						undefined,
						"danger",
					),
				),
		),
		h.section
			.class("settings-section")
			.children(
				heading(
					t("Help", "Hilfe"),
					twin
						? t(
								"Carl's AI twin can explain Tilly and walk you through it. Requires internet.",
								"Carls KI-Zwilling kann dir Tilly zeigen. Dafür brauchst du Internet.",
							)
						: t(
								"Ask Carl a question or report a problem.",
								"Stelle Carl eine Frage oder melde ein Problem.",
							),
				),
				h.div
					.class("settings-links")
					.children(
						twin
							? h.button
									.attr("data-syntwin-open", "")
									.prop("disabled", !m.online)
									.children(
										t(
											"Talk to Carl's AI twin",
											"Mit Carls KI-Zwilling sprechen",
										),
									)
							: null,
						h.a
							.attr("href", "mailto:assmann@hey.com")
							.children(t("Email Carl", "Carl eine E-Mail schreiben")),
						link(
							`${github}/issues/new`,
							t("Create a GitHub issue", "GitHub-Issue erstellen"),
						),
					),
			),
		h.section
			.class("settings-section")
			.children(
				heading(
					t("About", "Über Tilly"),
					t("Links to Tilly resources.", "Links zu Tilly-Ressourcen."),
				),
				h.div
					.class("settings-about")
					.children(
						link(
							"/",
							"Website",
							"M12 2V5M9 8a3 3 0 1 1 6 0a3 3 0 1 1-6 0M10 10L4 21M14 10L20 21M3 13Q12 23 21 13",
						),
						link(
							`${home}blog/pragmatic-relationship-journaling`,
							"Blog",
							"M5 19V6Q5 3 8 3H20V17H8A2 2 0 0 0 8 21H20M10 3V8M18 17V21",
						),
						link(
							`${home}privacy`,
							t("Privacy Policy", "Datenschutz"),
							"M3 7Q3 2 12 2T21 7V11Q21 17 12 22Q3 17 3 11Z",
						),
						link(
							github,
							"GitHub",
							"M9 22A10 10 0 1 1 15 22V18Q15 16 14 16C19 15 20 12 18 9L18 6L15 7Q12 6 9 7L6 6V9C4 12 5 15 10 16Q9 16 9 18V22M9 19Q7 20 5 17",
						),
					),
			),
	)
}

function backupDialog({ h, m, data, t, button, run }: UI, importing: boolean) {
	const title = importing
		? t("Import Data", "Daten importieren")
		: t("Export Data", "Daten exportieren")
	const empty = !data.entries.some(e => e.kind === "person")
	return h.div.onMount(SettingsDialog({})).children(
		h.button
			.class(importing ? "settings-import" : "settings-export")
			.attr("type", "button")
			.prop("disabled", m.busy)
			.children(title),
		h.dialog
			.class("settings-dialog")
			.attrs({ "aria-label": title, closedby: "any" })
			.children(
				h.h2.children(title),
				h.button
					.class("dialog-close")
					.attrs({ type: "button", "aria-label": t("Close", "Schließen") })
					.children(icon(h, "x-lg")),
				h.form.children(
					importing
						? [
								h.small
									.class("settings-alert danger")
									.children(
										t(
											"Importing adds people to your list and may create duplicates.",
											"Beim Import werden Personen hinzugefügt. Dabei können Duplikate entstehen.",
										),
									),
								h.label.children(
									t("Tilly File", "Tilly-Datei"),
									h.input
										.attrs({ type: "file", accept: ".json,application/json" })
										.on("change", ({ files }) =>
											files[0]
												? Message.Confirm({
														action: Action.Import({ file: files[0] }),
													})
												: undefined,
										),
								),
							]
						: h.small.children(
								t(
									"Download all your relationship notes and details as JSON for backup or transfer to another device.",
									"Lade alle Beziehungsnotizen und Details als JSON zur Sicherung oder Übertragung auf ein anderes Gerät herunter.",
								),
							),
					h.div
						.class("settings-actions")
						.children(
							h.button
								.attr("type", "button")
								.children(t("Cancel", "Abbrechen")),
							importing
								? null
								: empty
									? h.button
											.class("primary empty-export")
											.attr("type", "button")
											.children(t("Download Data", "Daten herunterladen"))
									: button(
											t("Download Data", "Daten herunterladen"),
											run(Action.Export()),
											undefined,
											"primary",
										),
						),
					!importing && empty
						? h.small
								.attr("role", "status")
								.attr("hidden", "")
								.children(
									t(
										"There is no people data to export.",
										"Keine Personendaten zum Exportieren vorhanden.",
									),
								)
						: null,
				),
			),
	)
}

const SettingsDialog = Mount.make("Settings dialog", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		const dialog = node.querySelector("dialog")!
		const form = dialog.querySelector("form")!
		node.querySelector("button")!.addEventListener(
			"click",
			() => {
				form.reset()
				const status = form.querySelector<HTMLElement>("[role=status]")
				if (status) status.hidden = true
				dialog.showModal()
				form.querySelector<HTMLInputElement>("input")?.focus()
			},
			{ signal },
		)
		form.addEventListener("submit", () => dialog.close(), { signal })
		form.addEventListener(
			"change",
			() => {
				if (
					form.querySelector<HTMLInputElement>("input[type=file]")?.files
						?.length
				)
					dialog.close()
			},
			{ signal },
		)
		for (const button of dialog.querySelectorAll("button[type=button]"))
			button.addEventListener(
				"click",
				() => {
					if (button.classList.contains("empty-export"))
						dialog.querySelector<HTMLElement>("[role=status]")!.hidden = false
					else dialog.close()
				},
				{ signal },
			)
		return Effect.sync(() => controller.abort())
	}),
)

function preferences(ui: UI) {
	const { h, m, data, t, button, run } = ui
	const heading = sectionHeading(h)
	const saved = {
		name: data.profile,
		locale: data.locale,
		time: data.time,
		timezone: data.timezone,
	}
	const p = m.profile ?? saved
	const change = (patch: Partial<typeof p>) =>
		Message.Settings({ profile: { ...p, ...patch } })
	const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
	const current =
		saved.name || t("No display name set", "Kein Anzeigename gesetzt")
	const title = t("Change Display Name", "Anzeigename ändern")
	return [
		h.section.class("settings-section").children(
			heading(
				t("About You", "Über dich"),
				t(
					"Update your personal information.",
					"Aktualisiere deine persönlichen Angaben.",
				),
			),
			h.div.onMount(SettingsDialog({})).children(
				h.strong.children(t("Display Name", "Anzeigename")),
				h.div
					.class("settings-name")
					.children(
						h.span.children(current),
						h.button
							.attr("type", "button")
							.prop("disabled", m.busy)
							.children(t("Change", "Ändern")),
					),
				h.dialog
					.class("settings-dialog")
					.attrs({ "aria-label": title, closedby: "any" })
					.children(
						h.h2.children(title),
						h.button
							.class("dialog-close")
							.attrs({ type: "button", "aria-label": t("Close", "Schließen") })
							.children(icon(h, "x-lg")),
						h.form
							.attr("method", "dialog")
							.on(
								"submit",
								({ fields }) =>
									run(
										Action.Profile({ ...p, name: fields.name ?? saved.name }),
									),
								{ preventDefault: true },
							)
							.children(
								h.strong.children(
									t("Current display name", "Aktueller Anzeigename"),
								),
								h.small.children(current),
								h.label.children(
									t("New display name", "Neuer Anzeigename"),
									h.input
										.attrs({
											name: "name",
											autocomplete: "name",
											placeholder: t("Enter your name", "Gib deinen Namen ein"),
											value: saved.name,
										})
										.prop("required", true),
								),
								h.small.children(
									t(
										"This is the name that will be displayed in your profile",
										"Dieser Name wird in deinem Profil angezeigt",
									),
								),
								h.small
									.class("danger")
									.children(t("Name is required.", "Name ist erforderlich.")),
								h.div
									.class("settings-actions")
									.children(
										h.button
											.attr("type", "button")
											.children(t("Cancel", "Abbrechen")),
										h.button
											.attr("type", "submit")
											.class("primary")
											.prop("disabled", m.busy)
											.children(t("Save", "Speichern")),
									),
							),
					),
			),
		),
		h.section.class("settings-section").children(
			heading(
				t("Language", "Sprache"),
				t("Choose your preferred language.", "Wähle deine bevorzugte Sprache."),
			),
			h.div.class("settings-language").children(
				h.label
					.attr("for", "settings-language")
					.children(t("Language", "Sprache")),
				h.select
					.attr("id", "settings-language")
					.prop("disabled", m.busy)
					.on("change", ({ value }) =>
						run(Action.Profile({ ...p, locale: value === "de" ? "de" : "en" })),
					)
					.children(
						h.option
							.attr("value", "en")
							.prop("selected", p.locale === "en")
							.children(t("🇺🇸 English", "🇺🇸 Englisch")),
						h.option
							.attr("value", "de")
							.prop("selected", p.locale === "de")
							.children(t("🇩🇪 German", "🇩🇪 Deutsch")),
					),
				h.small.children(
					t("More languages coming soon", "Weitere Sprachen folgen bald"),
				),
			),
		),
		h.section.class("settings-section").children(
			heading(
				t("Push Notifications", "Push-Benachrichtigungen"),
				t(
					"Choose when you want to receive reminder notifications and manage your devices.",
					"Wähle die Uhrzeit für tägliche Erinnerungen und verwalte deine Geräte.",
				),
			),
			!data.signedIn
				? devices(ui)
				: h.form
						.on("submit", run(Action.Profile(p)), { preventDefault: true })
						.children(
							devices(ui),
							h.label.children(
								t("Notification time", "Benachrichtigungszeit"),
								h.input
									.attr("type", "time")
									.prop("required", true)
									.prop("value", p.time)
									.on("input", ({ value }) => change({ time: value })),
							),
							h.label.children(
								t("Time zone", "Zeitzone"),
								h.input
									.attr("placeholder", "Europe/Berlin")
									.prop("required", true)
									.prop("value", p.timezone)
									.on("input", ({ value }) => change({ timezone: value })),
							),
							p.timezone !== timezone
								? button(
										t(
											`Use device time zone (${timezone})`,
											`Gerätezeitzone verwenden (${timezone})`,
										),
										change({ timezone }),
									)
								: null,
							h.button
								.attr("type", "submit")
								.class("primary")
								.prop("disabled", m.busy)
								.children(t("Save", "Speichern")),
						),
		),
	]
}

function devices({ h, m, data, t, button, run }: UI) {
	if (!data.signedIn)
		return h.small
			.class("settings-alert")
			.attr("role", "alert")
			.children(
				h.svg
					.attrs({
						viewBox: "0 0 16 16",
						fill: "none",
						stroke: "currentColor",
						"aria-hidden": "true",
					})
					.children(
						h.path.attr("d", "M7 2Q8 0 9 2L15.5 14H.5ZM8 5V10M8 11V12.5"),
					),
				t(
					"Sign in to get access to push notifications",
					"Melde dich an, um Push-Benachrichtigungen zu erhalten.",
				),
			)
	const supported =
		"serviceWorker" in navigator &&
		"PushManager" in globalThis &&
		"Notification" in globalThis
	return h.div.attr("data-syntwin-hidden", "").children(
		h.strong.children(t("Devices", "Geräte")),
		!data.devices.length
			? h.small.children(
					t(
						"Add a device to start receiving reminders.",
						"Füge ein Gerät hinzu, um Erinnerungen zu erhalten.",
					),
				)
			: null,
		data.devices.map(d =>
			h.div
				.key(d.endpoint)
				.class("settings-actions")
				.children(
					h.button
						.attr("type", "button")
						.attr("aria-pressed", d.enabled ? "true" : "false")
						.prop("disabled", m.busy)
						.on("click", run(Action.ToggleDevice({ endpoint: d.endpoint })))
						.children(
							icon(h, d.enabled ? "bell-fill" : "bell"),
							`${d.name} · ${d.enabled ? t("On", "An") : t("Off", "Aus")}`,
						),
					button("Test", run(Action.TestPush({ endpoint: d.endpoint }))).prop(
						"disabled",
						m.busy || !m.online,
					),
					button(
						t("Remove", "Entfernen"),
						Message.Confirm({
							action: Action.RemoveDevice({ endpoint: d.endpoint }),
						}),
						undefined,
						"danger",
					),
				),
		),
		!supported
			? h.small
					.class("settings-alert")
					.children(
						t(
							"This browser doesn’t support push notifications. On iPhone or iPad, open Tilly from your home screen.",
							"Dieser Browser unterstützt keine Push-Benachrichtigungen. Öffne Tilly auf dem iPhone oder iPad vom Home-Bildschirm aus.",
						),
					)
			: Notification.permission === "denied"
				? h.small
						.class("settings-alert")
						.children(
							t(
								"Allow notifications for Tilly in your browser settings.",
								"Erlaube Benachrichtigungen für Tilly in deinen Browsereinstellungen.",
							),
						)
				: button(
						t("Enable notifications", "Benachrichtigungen aktivieren"),
						run(Action.EnablePush()),
					).prop("disabled", m.busy || !m.online),
	)
}
