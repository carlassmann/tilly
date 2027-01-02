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
	const link = (href: string, text: string) =>
		h.a
			.attrs({ href, target: "_blank", rel: "noopener noreferrer" })
			.children(text)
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
						: t(
								"Sign in to sync your data, manage your account, and access subscription features.",
								"Melde dich an, um deine Daten zu synchronisieren, dein Konto zu verwalten und Abofunktionen zu nutzen.",
							),
				),
				h.fieldset
					.prop("disabled", !m.online)
					.children(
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
									.class("settings-alert")
									.children(
										t(
											"Connect to the internet to sign in or manage your account.",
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
					"Back up your people, notes, photos, and reminders as a JSON file.",
					"Sichere deine Personen, Notizen, Fotos und Erinnerungen als JSON-Datei.",
				),
			),
			h.div.attr("data-syntwin-readonly", "").children(
				button(
					t("Download backup", "Sicherung herunterladen"),
					run(Action.Export()),
				),
				h.label.children(
					t("Import backup", "Sicherung importieren"),
					h.input
						.attr("type", "file")
						.attr("accept", ".json,application/json")
						.prop("disabled", m.busy)
						.on("change", ({ files }) =>
							files[0]
								? Message.Confirm({ action: Action.Import({ file: files[0] }) })
								: undefined,
						),
				),
				h.small.children(
					t(
						"Importing adds people to your list and may create duplicates.",
						"Beim Import werden Personen hinzugefügt. Dabei können Duplikate entstehen.",
					),
				),
				h.strong
					.class("danger")
					.children(t("Delete all data", "Alle Daten löschen")),
				h.small.children(
					t(
						"This permanently deletes people, notes, reminders, and chats. Download a backup first. Chats aren’t included in the backup.",
						"Personen, Notizen, Erinnerungen und Chats werden endgültig gelöscht. Lade vorher eine Sicherung herunter. Chats sind darin nicht enthalten.",
					),
				),
				button(
					t("Delete all data", "Alle Daten löschen"),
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
								"Carl’s AI twin can walk you through Tilly. Requires internet.",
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
										icon(h, "chat"),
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
						link(`${home}feedback`, "Feedback"),
					),
			),
		h.section
			.class("settings-section")
			.children(
				heading(
					t("About", "Über Tilly"),
					t(
						"More about Tilly and your privacy.",
						"Mehr über Tilly und den Datenschutz.",
					),
				),
				h.div
					.class("settings-links")
					.children(
						link(home, "Website"),
						link(`${home}blog/pragmatic-relationship-journaling`, "Blog"),
						link(`${home}privacy`, t("Privacy", "Datenschutz")),
						link(github, "GitHub"),
					),
			),
	)
}

function preferences(ui: UI) {
	const { h, m, data, t, button, run } = ui
	const heading = sectionHeading(h)
	const p = m.profile ?? {
		name: data.profile,
		locale: data.locale,
		time: data.time,
		timezone: data.timezone,
	}
	const change = (patch: Partial<typeof p>) =>
		Message.Settings({ profile: { ...p, ...patch } })
	const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
	return h.form
		.on("submit", run(Action.Profile(p)), { preventDefault: true })
		.children(
			h.section.class("settings-section").children(
				heading(
					t("About You", "Über dich"),
					t(
						"Update your personal information.",
						"Aktualisiere deine persönlichen Angaben.",
					),
				),
				h.label.children(
					t("Display Name", "Anzeigename"),
					h.input
						.attr("autocomplete", "name")
						.prop("value", p.name)
						.on("input", ({ value }) => change({ name: value })),
				),
			),
			h.section.class("settings-section").children(
				heading(
					t("Language", "Sprache"),
					t(
						"Choose your preferred language.",
						"Wähle deine bevorzugte Sprache.",
					),
				),
				h.label.children(
					t("Language", "Sprache"),
					h.select
						.on("change", ({ value }) =>
							change({ locale: value === "de" ? "de" : "en" }),
						)
						.children(
							h.option
								.attr("value", "en")
								.prop("selected", p.locale === "en")
								.children("English"),
							h.option
								.attr("value", "de")
								.prop("selected", p.locale === "de")
								.children("Deutsch"),
						),
				),
			),
			h.section.class("settings-section").children(
				heading(
					t("Push Notifications", "Push-Benachrichtigungen"),
					t(
						"Choose when to receive daily reminders and manage your devices.",
						"Wähle die Uhrzeit für tägliche Erinnerungen und verwalte deine Geräte.",
					),
				),
				h.div.children(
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
				),
			),
			h.div
				.class(m.profile ? "settings-save pending" : "settings-save")
				.children(
					h.button
						.attr("type", "submit")
						.class("primary")
						.prop("disabled", m.busy)
						.children(t("Save", "Speichern")),
				),
		)
}

function devices({ h, m, data, t, button, run }: UI) {
	if (!data.signedIn)
		return h.small
			.class("settings-alert")
			.children(
				t(
					"Sign in to receive push notifications.",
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
