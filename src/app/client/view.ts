import { Effect, Result } from "effect"
import { Mount } from "effect/ui"
import { type Html, Markdown, MarkdownParser } from "effect/ui/html"
import { list, listEditor } from "./lists"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { tour } from "./tour"
import { status } from "./pwa"
import { editor } from "./editor"
import { settings } from "./settings"
import { assistant } from "./assistant"
import { journalRow } from "./journal"
import { invitation } from "./sharing"
import { testIds } from "#shared/lib/test-ids"
import { Photo } from "./media"
import {
	personOptions,
	deletedPerson,
	restorePerson,
	highlight,
	summary,
} from "./person-detail"
import "./person-detail.css"
import { icons } from "./icons"
import { Tap, Sheet, Swipe, TouchSurface } from "./motion"
import {
	Action,
	Message,
	blank,
	type Model,
	type Snapshot,
	type Entry,
	type Draft,
} from "./model"

type H = Html.H<Message>
function markdown(h: H, text: string, preview = false) {
	let parsed = MarkdownParser.parseMarkdown(text)
	if (Result.isFailure(parsed)) return h.p.children(text)
	return Markdown.view(h, parsed.success, {
		views: {
			// Don't load remote images embedded in shared notes or model output.
			Image: (h, image) => h.span.children(image.alt),
			Link: (h, link, content) =>
				preview
					? h.span.children(content)
					: h.a
							.attr("href", link.url)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(content),
		},
	}).class("markdown")
}
function photo(h: H, id: string, size = 640) {
	return h.img
		.key(id)
		.class(size === 96 ? "initial" : "photo")
		.attr("alt", "")
		.onMount(Photo({ id, size }))
}
function controls(h: H, m: Model, data: Snapshot) {
	const t = (en: string, de: string) => (data.locale === "de" ? de : en)
	const button = (label: string, msg: Message, id?: string, style = "") =>
		h.button
			.attr("type", "button")
			.attr("data-testid", id)
			.attr(
				"data-syntwin-readonly",
				msg._tag === "Run" &&
					(msg.action._tag === "SignIn" || msg.action._tag === "SignUp")
					? ""
					: undefined,
			)
			.class(style)
			.prop(
				"disabled",
				m.busy && !(msg._tag === "Run" && msg.action._tag === "Stop"),
			)
			.on("click", msg)
			.children(label)
	const run = (action: Action) => Message.Run({ action })
	const go = (to: string) => Message.Go({ to: `/app/${to}` })
	const edit = (draft: Draft | null) => Message.Edit({ draft })
	const title = {
		person: t("People", "Personen"),
		note: t("Notes", "Notizen"),
		reminder: t("Reminders", "Erinnerungen"),
	}
	const add = {
		person: t("Add person", "Person hinzufügen"),
		note: t("Add note", "Notiz hinzufügen"),
		reminder: t("Add reminder", "Erinnerung hinzufügen"),
	}
	const duePeople = new Set(
		data.entries
			.filter(
				e =>
					e.kind === "reminder" && !e.done && !e.deleted && e.date <= m.today,
			)
			.map(e => e.personId),
	)
	const people = data.entries.filter(e => e.kind === "person" && !e.deleted)
	return { h, m, data, t, button, run, go, edit, title, add, people, duePeople }
}
export type UI = ReturnType<typeof controls>
export { markdown, photo, icon, restore, relativeTime, authButtons }

function icon(h: H, name: keyof typeof icons) {
	return h.svg
		.attrs({
			viewBox: "0 0 16 16",
			fill: "currentColor",
			"aria-hidden": "true",
		})
		.children(icons[name].map(d => h.path.attr("d", d)))
}

function navigation({ h, m, t, title, go }: UI, due: number) {
	let current = m.route.page === "person" ? "people" : m.route.page
	let tabs = [
		["people", title.person, testIds.nav.peopleTab],
		["notes", title.note],
		["reminders", t("Reminder", "Erinnerungen"), testIds.nav.remindersTab],
		["assistant", "Tilly"],
		["settings", t("Settings", "Einstellungen")],
	] as const
	const glyph = {
		people: "people",
		notes: "file-earmark-text",
		reminders: "bell",
		assistant: "chat",
		settings: "gear",
	} as const
	return h.nav
		.attr("aria-label", t("Main navigation", "Hauptnavigation"))
		.children(
			tabs.map(([to, label, id]) =>
				h.button
					.key(to)
					.onMount(Tap({}))
					.attr("aria-label", label)
					.attr("type", "button")
					.attr("data-testid", id)
					.attr("aria-current", current === to ? "page" : undefined)
					.class(current === to ? "current" : "")
					.on("click", go(to))
					.children(
						icon(h, current === to ? `${glyph[to]}-fill` : glyph[to]),
						h.span.class("tab-label").children(label),
						to === "reminders" && due
							? h.span.class("badge").children(due > 9 ? "9+" : String(due))
							: null,
					),
			),
		)
}

const Toast = Mount.make("Save feedback", {}, () =>
	Effect.sleep("8 seconds").pipe(Effect.as(Message.DismissNotice())),
)

export function view(h: H, m: Model) {
	const data = m.data
	if (!data) return h.p.attr("role", "status").children(m.error || "Tilly …")
	const ui = controls(h, m, data)
	const { t, button, run, people } = ui
	const page = m.route.page
	if (data.loading) {
		const selected = people.find(p => p.id === m.route.id)
		const query = m.query.toLocaleLowerCase()
		return h.main.class("tilly").children(
			h.p
				.attr("role", "status")
				.children(
					m.error || t("Loading your journal…", "Journal wird geladen…"),
				),
			page !== "person" && page !== "people"
				? button(ui.title.person, ui.go("people"))
				: selected
					? [
							h.h1.children(selected.name),
							h.p.children(selected.content),
							button(ui.title.person, ui.go("people")),
						]
					: h.section.children(
							h.h1.children(ui.title.person),
							h.input
								.attr("type", "search")
								.attr("aria-label", t("Search", "Suchen"))
								.prop("value", m.query)
								.on("input", ({ value }) => Message.Search({ query: value })),
							people
								.filter(p =>
									`${p.name} ${p.content}`.toLocaleLowerCase().includes(query),
								)
								.slice(0, 50)
								.map(p =>
									h.button
										.key(p.id)
										.class("entry")
										.on("click", ui.go(`people/${p.id}`))
										.children(p.name),
								),
						),
		)
	}
	const activePeople = new Set(people.map(p => p.id))
	const due = data.entries.filter(
		e =>
			e.kind === "reminder" &&
			!e.done &&
			!e.deleted &&
			e.date <= m.today &&
			activePeople.has(e.personId),
	).length
	const trashed =
		m.route.page === "people" && !m.confirm && m.expanded
			? data.entries.find(
					e => e.kind === "person" && e.deleted && e.id === m.expanded,
				)
			: undefined
	const welcome = page === "welcome" || page === "tour"
	return h.main
		.class("tilly")
		.onMount(TouchSurface({}))
		.children(
			status(ui),
			welcome ? null : navigation(ui, due),
			data.localOnly &&
				m.online &&
				!welcome &&
				!m.draft &&
				!m.confirm &&
				!m.list
				? h.aside
						.class("local-storage")
						.attr("role", "status")
						.children(
							h.strong.children(t("Not Signed In", "Nicht angemeldet")),
							h.small.children(
								t(
									"Without sign in, the data is only stored in the browser",
									"Ohne Anmeldung werden die Daten nur im Browser gespeichert.",
								),
							),
							h.div.children(
								button(t("Dismiss", "Ausblenden"), Message.DismissLocal()),
								button(
									t("Sign In", "Anmelden"),
									run(Action.SignIn()),
									undefined,
									"primary",
								),
							),
						)
				: null,
			m.error && !m.draft && !m.confirm && !m.list
				? h.p.class("error").attr("role", "alert").children(m.error)
				: null,
			m.notice.includes("/app/invite#/person/")
				? null
				: m.notice
					? h.p
							.key(`notice:${m.runId}`)
							.class("notice toast")
							.onMount(Toast({}))
							.attr("role", "status")
							.attr("data-syntwin-hidden", "")
							.children(
								m.notice,
								m.undo ? button(t("Undo", "Rückgängig"), run(m.undo)) : null,
							)
					: null,
			screen(ui),
			trashed ? restorePerson(ui, trashed) : null,
			m.confirm || m.list || m.draft
				? h.dialog
						.key(m.confirm ? "confirmation" : m.list ? "list-editor" : "editor")
						.class("sheet")
						.attr("role", m.confirm ? "alertdialog" : "dialog")
						.attr(
							"aria-label",
							m.list && !m.confirm ? t("List", "Liste") : undefined,
						)
						.attr(
							"aria-labelledby",
							m.list && !m.confirm ? undefined : "editor-title",
						)
						.onMount(Sheet({}))
						.children(
							h.div.class("handle"),
							h.button
								.class("close")
								.attr("aria-label", t("Close", "Schließen"))
								.prop("disabled", m.busy)
								.on(
									"click",
									m.confirm
										? Message.Confirm({ action: null })
										: m.list
											? Message.List({ list: null })
											: ui.edit(null),
								)
								.children(icon(h, "x-lg")),
							m.error
								? h.p.class("error").attr("role", "alert").children(m.error)
								: null,
							m.confirm
								? h.section
										.class("panel")
										.attr("data-syntwin-readonly", "")
										.children(
											h.h2
												.attr("id", "editor-title")
												.children(
													m.confirm._tag === "SaveList"
														? t(
																`Delete ${m.confirm.list.oldTag} List`,
																`Liste ${m.confirm.list.oldTag} löschen`,
															)
														: m.confirm._tag === "Revoke"
															? t(
																	"Revoke access for this invite?",
																	"Zugriff für diese Einladung widerrufen?",
																)
															: m.confirm._tag === "Delete"
																? t("Delete Person", "Person löschen")
																: m.confirm._tag === "Import"
																	? t(
																			"Add the backup to your existing people? This may create duplicates.",
																			"Sicherung hinzufügen? Es können Duplikate entstehen.",
																		)
																	: m.confirm._tag === "Erase"
																		? t(
																				"Permanently delete all people and chats?",
																				"Alle Personen und Chats endgültig löschen?",
																			)
																		: m.confirm._tag === "Purge"
																			? t(
																					"Permanently delete this item?",
																					"Eintrag endgültig löschen?",
																				)
																			: m.confirm._tag === "Leave"
																				? t(
																						"Remove this person from your list? Others will keep their access.",
																						"Person aus deiner Liste entfernen? Andere behalten ihren Zugriff.",
																					)
																				: t("Are you sure?", "Bist du sicher?"),
												),
											m.confirm._tag === "SaveList"
												? listDeletion(ui, m.confirm.list.oldTag)
												: m.confirm._tag === "Delete"
													? deleteDescription(ui, m.confirm.id)
													: m.confirm._tag === "Revoke"
														? revocation(ui, m.confirm.group)
														: null,
											button(
												t("Cancel", "Abbrechen"),
												Message.Confirm({ action: null }),
											),
											m.confirm._tag === "Erase"
												? h.label.children(
														t(
															"Type “delete all my data” to confirm.",
															"Gib „delete all my data“ zur Bestätigung ein.",
														),
														h.input
															.prop("value", m.confirmation)
															.on("input", ({ value }) =>
																Message.Confirmation({ value }),
															),
													)
												: null,
											m.confirm._tag === "Erase" &&
												m.confirmation !== "delete all my data"
												? null
												: button(
														m.confirm._tag === "SaveList"
															? t("Delete", "Löschen")
															: m.confirm._tag === "Delete"
																? t("Delete Person", "Person löschen")
																: t("Confirm", "Bestätigen"),
														run(m.confirm),
														m.confirm._tag === "Delete"
															? testIds.person.deleteConfirmButton
															: undefined,
														"danger",
													),
										)
								: m.list
									? listEditor(ui, m.list)
									: m.draft
										? editor(ui, m.draft)
										: null,
						)
				: null,
		)
}
function listDeletion({ h, t, people }: UI, tag: string) {
	const count = people.filter(p =>
		extractHashtags(p.content).includes(tag),
	).length
	return h.p.children(
		t(
			`This will remove ${tag} from ${count} people. This action cannot be undone.`,
			`Dies entfernt ${tag} von ${count} Personen. Diese Aktion kann nicht rückgängig gemacht werden.`,
		),
	)
}
function deleteDescription({ h, t, people }: UI, id: string) {
	const name =
		people.find(p => p.id === id)?.name ?? t("this person", "diese Person")
	return h.p.children(
		t(
			`Delete ${name}? You can restore this person and their notes and reminders for 30 days.`,
			`${name} löschen? Du kannst diese Person mit ihren Notizen und Erinnerungen 30 Tage lang wiederherstellen.`,
		),
	)
}
function revocation({ h, t, m }: UI, group: string) {
	const access = m.access.find(a => a.group === group)
	return h.p.children(
		access?.pending
			? t("The link will stop working.", "Der Link wird ungültig.")
			: t(
					"Everyone who joined with this link will lose access: ",
					"Alle über diesen Link eingeladenen Personen verlieren den Zugriff: ",
				) + (access?.members ?? ""),
	)
}

function screen(ui: UI) {
	const { h, m, t, button, data } = ui
	const { page, id, tab } = m.route
	switch (page) {
		case "welcome":
		case "tour":
			return tour(ui)
		case "people":
			return list(ui, "person")
		case "notes":
			return list(ui, "note")
		case "reminders":
			return list(ui, "reminder")
		case "person": {
			const p = data.entries.find(e => e.kind === "person" && e.id === id)
			if (!p)
				return h.p.children(t("Person unavailable", "Person nicht verfügbar"))
			const actions = t("Actions", "Aktionen")
			const toggle = Message.Expand({ id })
			const open =
				!p.deleted && !m.draft && !m.confirm && !m.list && m.expanded === id
			const avatar = p.images.length
				? photo(h, p.images[0], 192).attr("alt", p.name)
				: h.span.class("initial").children(Array.from(p.name)[0] ?? "")
			return h.div
				.class("person-detail")
				.children(
					h.section
						.class("person")
						.children(
							p.deleted
								? avatar
								: h.button
										.class("person-avatar")
										.attr("type", "button")
										.attr("aria-label", `${actions}: ${p.name}`)
										.attr("aria-haspopup", "dialog")
										.prop("disabled", m.busy)
										.on("click", toggle)
										.children(avatar),
							h.div
								.class("person-info")
								.children(
									h.div
										.class("row")
										.children(
											h.h1
												.attr("data-testid", testIds.person.detailName)
												.children(p.name),
											p.shared && p.deleted
												? leave(ui, id)
												: p.deleted
													? restore(ui, p)
													: button(
															actions,
															toggle,
															testIds.person.actionsTrigger,
														).attr("aria-haspopup", "dialog"),
										),
									p.content
										? h.p
												.attr("data-testid", testIds.person.detailSummary)
												.children(
													p.content
														.split(/(#[a-zA-Z0-9_]+)/)
														.map((part, i) =>
															i % 2 ? h.strong.children(part) : part,
														),
												)
										: null,
									p.shared
										? h.small.children(t("Shared with you", "Mit dir geteilt"))
										: null,
									h.small.children(
										t("added ", "hinzugefügt "),
										relativeTime(ui, p.created ?? p.updated),
										p.created !== undefined && p.updated !== p.created
											? t(" • Updated ", " • Aktualisiert ") +
													relativeTime(ui, p.updated)
											: null,
									),
								),
						),
					p.deleted ? null : list(ui, tab),
					open ? personOptions(ui, p) : null,
				)
		}
		case "invite":
			return invitation(ui)
		case "assistant":
			return assistant(ui)
		case "settings":
			return settings(ui)
		case "missing":
			return h.h1.children(t("Page not found", "Seite nicht gefunden"))
	}
}

function leave({ button, t }: UI, id: string) {
	return button(
		t("Remove from my list", "Aus meiner Liste entfernen"),
		Message.Confirm({ action: Action.Leave({ id }) }),
		undefined,
		"danger",
	)
}
function restore({ button, run, t, h }: UI, e: Entry) {
	return h.div.children(
		button(
			t("Restore", "Wiederherstellen"),
			run(
				Action.Delete({
					kind: e.kind,
					id: e.id,
					personId: e.personId,
					deleted: false,
				}),
			),
			testIds[e.kind].restoreButton,
		),
		e.shared
			? null
			: button(
					t("Delete forever", "Endgültig löschen"),
					Message.Confirm({
						action: Action.Purge({
							id: e.id,
							kind: e.kind,
							personId: e.personId,
						}),
					}),
					undefined,
					"danger",
				),
	)
}
const distances = {
	en: new Intl.RelativeTimeFormat("en"),
	de: new Intl.RelativeTimeFormat("de"),
}
function relativeTime(ui: UI, when: number) {
	const elapsed = Math.max(0, Date.now() - when)
	if (elapsed < 60000)
		return ui.t("less than a minute ago", "vor weniger als einer Minute")
	const unit =
		elapsed < 3600000 ? "minute" : elapsed < 86400000 ? "hour" : "day"
	return distances[ui.data.locale].format(
		-Math.round(
			elapsed / { minute: 60000, hour: 3600000, day: 86400000 }[unit],
		),
		unit,
	)
}
export function row(ui: UI, e: Entry) {
	const { h, m, run, go, edit, t } = ui
	const { kind, id, personId } = e
	const person = kind === "person"
	const reminder = kind === "reminder"
	const ids = testIds[kind]

	const open = m.expanded === id
	const toggle = Message.Expand({ id })
	const detail = go(`people/${id}`)
	const personLink = () =>
		h.a
			.attr("href", `/app/people/${id}`)
			.attr("draggable", "false")
			.on(
				"click",
				({ ctrl, meta, shift, alt, button }) =>
					ctrl || meta || shift || alt || button !== 0 ? undefined : detail,
				{ preventDefault: true },
			)
	const secondary = person
		? edit(blank("note", id, m.today))
		: reminder
			? run(Action.Complete({ id, personId, done: !e.done }))
			: run(Action.Pin({ id, personId, pinned: !e.pinned }))
	return h.article
		.key(id)
		.onMount(Swipe({}))
		.attr("data-testid", ids.listItem)
		.attr(`data-${kind}-id`, id)
		.attr(
			`data-${kind}-status`,
			e.deleted ? "deleted" : e.done ? "done" : "active",
		)
		.children(
			e.deleted
				? h.button
						.class("right-swipe restore")
						.attr("inert", "")
						.on(
							"click",
							run(Action.Delete({ kind, id, personId, deleted: false })),
						)
						.children(icon(h, "arrow-counterclockwise"), t("Restore", "Zurück"))
				: h.button
						.class("right-swipe")
						.attr("inert", "")
						.on("click", secondary)
						.children(
							icon(
								h,
								person ? "file-earmark-text" : reminder ? "check-lg" : "pin",
							),
							person
								? t("Add Note", "Notiz hinzufügen")
								: reminder
									? e.done
										? t("Reopen", "Öffnen")
										: t("Done", "Erledigt")
									: e.pinned
										? t("Unpin", "Lösen")
										: t("Pin", "Anheften"),
						),
			e.deleted && !e.shared
				? h.button
						.class("left-swipe")
						.attr("inert", "")
						.on(
							"click",
							Message.Confirm({ action: Action.Purge({ id, personId, kind }) }),
						)
						.children(icon(h, "trash"), t("Delete forever", "Endgültig"))
				: !e.deleted && !(person && e.shared)
					? h.button
							.class("left-swipe")
							.attr("inert", "")
							.on(
								"click",
								run(Action.Delete({ kind, id, personId, deleted: true })),
							)
							.children(icon(h, "trash"), t("Delete", "Löschen"))
					: null,
			h.div.class("front").children(
				person && e.deleted
					? deletedPerson(ui, e)
					: person
						? h.div.class("entry").children(
								personLink()
									.attr("aria-label", e.name)
									.children(
										e.images.length
											? photo(h, e.images[0], 96)
											: h.span.class("initial").children(e.name.slice(0, 1)),
									),
								h.div.class("identity").children(
									h.div
										.class("person-name")
										.children(
											personLink().children(highlight(ui, e.name)),
											e.shared ? icon(h, "people") : null,
											ui.duePeople.has(id)
												? h.span
														.class("due-dot")
														.attr(
															"title",
															t("Reminder due", "Erinnerung fällig"),
														)
												: null,
										),
									h.small.children(relativeTime(ui, e.updated)),
									h.button
										.class("summary")
										.attr("aria-expanded", open ? "true" : "false")
										.attr(
											"aria-label",
											`${t("Actions", "Aktionen")}: ${e.name}`,
										)
										.on("click", toggle)
										.children(
											h.span.class("preview").children(summary(ui, e.content)),
										),
								),
							)
						: journalRow(ui, e),
				person && !e.deleted
					? h.div
							.class("person-tools")
							.attr("inert", open ? undefined : "")
							.children(
								h.div.class("actions").children(
									h.button
										.attr("aria-label", t("Collapse", "Einklappen"))
										.on("click", toggle)
										.children(
											icon(h, "chevron-up"),
											h.span.children(t("Show less", "Weniger anzeigen")),
										),
									h.button
										.attr("aria-label", t("Note", "Notiz"))
										.on("click", secondary)
										.children(
											icon(h, "file-earmark-text"),
											h.span.children(t("Add Note", "Notiz hinzufügen")),
										),
									h.button
										.on("click", edit(blank("reminder", id, m.today)))
										.children(
											icon(h, "bell"),
											h.span.children(
												t("Add Reminder", "Erinnerung hinzufügen"),
											),
										),
									h.button
										.on("click", detail)
										.children(
											icon(h, "person-fill"),
											h.span.children(t("View Person", "Person anzeigen")),
										),
									e.shared
										? leave(ui, id)
										: h.button
												.class("danger")
												.attr("data-testid", ids.deleteButton)
												.on(
													"click",
													run(
														Action.Delete({
															kind,
															id,
															personId,
															deleted: true,
														}),
													),
												)
												.children(
													icon(h, "trash"),
													h.span.children(t("Delete", "Löschen")),
												),
								),
							)
					: null,
			),
		)
}

function authButtons({ h, t, button, run }: UI) {
	return h.div
		.class("auth")
		.children(
			button(
				t("Sign In", "Anmelden"),
				run(Action.SignIn()),
				undefined,
				"primary",
			),
			button(t("Sign Up", "Registrieren"), run(Action.SignUp())),
		)
}
