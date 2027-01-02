import { Result } from "effect"
import { type Html, Markdown, MarkdownParser } from "effect/ui/html"
import {
	PUBLIC_SYNTWIN_ENABLED,
	PUBLIC_SYNTWIN_ROOM_ID,
} from "#shared/public-env"
import { testIds } from "#shared/lib/test-ids"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { Photo } from "./media"
import { icons } from "./icons"
import { Tap, Sheet, Swipe, QuickSearch } from "./motion"
import {
	Action,
	Message,
	blank,
	visible,
	type Model,
	type Snapshot,
	type Entry,
	type Draft,
	type Kind,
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
	const people = data.entries.filter(e => e.kind === "person" && !e.deleted)
	return { h, m, data, t, button, run, go, edit, title, add, people }
}
type UI = ReturnType<typeof controls>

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

export function view(h: H, m: Model) {
	const data = m.data
	if (!data) return h.p.attr("role", "status").children("Tilly …")
	const ui = controls(h, m, data)
	const { t, button, run, people } = ui
	const page = m.route.page
	const activePeople = new Set(people.map(p => p.id))
	const due = data.entries.filter(
		e =>
			e.kind === "reminder" &&
			!e.done &&
			!e.deleted &&
			e.date <= m.today &&
			activePeople.has(e.personId),
	).length
	const welcome = page === "welcome" || page === "tour"
	return h.main.class("tilly").children(
		!m.online || m.updateReady
			? h.header.children(
					!m.online ? h.small.children("Offline") : null,
					m.updateReady
						? button(t("Update", "Aktualisieren"), run(Action.Upgrade()))
						: null,
				)
			: null,
		welcome ? null : navigation(ui, due),
		data.localOnly && m.online && !welcome && !m.draft && !m.confirm && !m.list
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
		m.error && !m.draft
			? h.p.class("error").attr("role", "alert").children(m.error)
			: null,
		m.notice
			? h.p
					.class("notice")
					.attr("role", "status")
					.attr("data-syntwin-hidden", "")
					.children(m.notice)
			: null,
		!m.confirm && !m.list ? screen(ui) : null,
		m.confirm
			? h.section
					.class("panel")
					.attr("data-syntwin-readonly", "")
					.children(
						h.h2.children(
							m.confirm._tag === "Import"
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
						button(t("Cancel", "Abbrechen"), Message.Confirm({ action: null })),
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
									t("Confirm", "Bestätigen"),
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
					? h.dialog
							.class("sheet")
							.attr("aria-labelledby", "editor-title")
							.onMount(Sheet({}))
							.children(
								h.div.class("handle"),
								h.button
									.class("close")
									.attr("aria-label", t("Close", "Schließen"))
									.prop("disabled", m.busy)
									.on("click", ui.edit(null))
									.children(icon(h, "x-lg")),
								m.error
									? h.p.class("error").attr("role", "alert").children(m.error)
									: null,
								editor(ui, m.draft),
							)
					: null,
	)
}

function screen(ui: UI) {
	const { h, m, t, button, run, go, data, edit } = ui
	const { page, id, tab } = m.route
	switch (page) {
		case "welcome":
		case "tour":
			return h.section
				.class("welcome")
				.children(
					h.h1.children(t("Stay in touch", "Bleib in Kontakt")),
					h.p.children(
						t(
							"Keep notes about the people you care about and remember when to reach out.",
							"Halte fest, was deinen Liebsten wichtig ist, und lass dich ans Melden erinnern.",
						),
					),
					page === "tour"
						? h.p.children(
								t(
									"Add a person, use #tags in their summary to group friends, then add notes or a repeating reminder. Sign in to sync across devices.",
									"Lege eine Person an, gruppiere Freunde mit #Tags und füge Notizen oder wiederkehrende Erinnerungen hinzu. Melde dich zum Synchronisieren an.",
								),
							)
						: button(t("Take a tour", "Rundgang"), go("tour")),
					button(
						t("Get started", "Loslegen"),
						go("people"),
						testIds.tour.skipButton,
						"primary",
					),
					!data.signedIn
						? button(t("Sign in", "Anmelden"), run(Action.SignIn()))
						: null,
				)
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
			return h.div.children(
				h.section.class("person").children(
					p.images.length
						? photo(h, p.images[0])
						: h.span.class("initial").children(p.name.slice(0, 1)),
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
											t("Actions", "Aktionen"),
											Message.Expand({ id }),
											testIds.person.actionsTrigger,
										),
						),
					h.p
						.attr("data-testid", testIds.person.detailSummary)
						.children(p.content),
					h.small.children(
						t("added ", "hinzugefügt "),
						relativeTime(ui, p.created ?? p.updated),
					),
					m.expanded === id
						? h.div.children(
								button(
									t("Edit", "Bearbeiten"),
									edit(p),
									testIds.person.editButton,
								),
								!p.shared && data.signedIn && data.plus
									? button(
											t("Create invite link", "Einladungslink erstellen"),
											run(Action.Invite({ id })),
										)
									: null,
								p.shared ? leave(ui, id) : remove(ui, p),
								!p.shared && data.signedIn
									? button(
											t("Manage access", "Zugriff verwalten"),
											run(Action.Access({ id })),
										)
									: null,
								m.access.map(a =>
									h.div.key(a.group).children(
										a.members,
										button(
											t("Revoke", "Widerrufen"),
											Message.Confirm({
												action: Action.Revoke({ id, group: a.group }),
											}),
										),
									),
								),
							)
						: null,
				),
				p.deleted ? null : list(ui, tab),
			)
		}
		case "invite":
			return h.section.children(
				h.h1.children(t("Invitation", "Einladung")),
				data.signedIn
					? button(
							t("Accept invitation", "Einladung annehmen"),
							run(Action.Accept()),
						)
					: button(t("Sign in", "Anmelden"), run(Action.SignIn())),
			)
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
function remove({ button, t }: UI, e: Entry) {
	const action = Action.Delete({
		kind: e.kind,
		id: e.id,
		personId: e.personId,
		deleted: true,
	})
	return button(
		t("Delete", "Löschen"),
		e.kind === "person" ? Message.Confirm({ action }) : Message.Run({ action }),
		testIds[e.kind].deleteButton,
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
function listEditor(
	{ h, t, button, run, people, m }: UI,
	list: NonNullable<Model["list"]>,
) {
	return h.form
		.class("panel")
		.on("submit", run(Action.SaveList({ list })), { preventDefault: true })
		.children(
			h.label.children(
				t("List name", "Listenname"),
				h.input
					.prop("required", true)
					.prop("value", list.name)
					.on("input", ({ value }) =>
						Message.List({ list: { ...list, name: value } }),
					),
			),
			people.map(p => {
				const checked = list.selected.includes(p.id)
				return h.label.key(p.id).children(
					h.input
						.attr("type", "checkbox")
						.prop("checked", checked)
						.on(
							"change",
							Message.List({
								list: {
									...list,
									selected: checked
										? list.selected.filter(id => id !== p.id)
										: [...list.selected, p.id],
								},
							}),
						),
					p.name,
				)
			}),
			button(t("Cancel", "Abbrechen"), Message.List({ list: null })),
			h.button
				.class("primary")
				.prop("disabled", m.busy)
				.children(t("Save", "Speichern")),
		)
}
function list(ui: UI, kind: Kind) {
	const { h, m, t, button, title, add, edit, people, go } = ui
	const rows = visible(m, kind)
	const tags =
		m.route.page === "person"
			? []
			: [...new Set(people.flatMap(p => extractHashtags(p.content)))]
	const filters = [
		"active",
		...(kind === "reminder" ? ["done" as const] : []),
		"deleted",
	] as const
	const labels = {
		active: t("Active", "Aktiv"),
		done: t("Done", "Erledigt"),
		deleted: t("Deleted", "Gelöscht"),
	}
	const create = edit(blank(kind, m.route.id, m.today))
	if (kind === "person" && !ui.data.entries.some(e => e.kind === "person"))
		return h.section.children(
			h.h1.children(title.person),
			h.div
				.class("first")
				.children(
					h.div.children(icon(h, "people-fill")),
					h.h2.children(
						t(
							"Each Person has their own space",
							"Jede Person hat ihren eigenen Bereich",
						),
					),
					h.p.children(
						t(
							"Tilly organizes your journal by person. Get started by adding someone important.",
							"Tilly organisiert dein Journal nach Personen. Beginne, indem du jemand Wichtiges hinzufügst.",
						),
					),
					h.button
						.class("primary")
						.attr("data-testid", testIds.person.newButton)
						.on("click", create)
						.children(
							icon(h, "people-fill"),
							t("Add Person", "Person hinzufügen"),
						),
				),
		)
	const placeholder = {
		person: t("Find someone...", "Jemanden finden..."),
		note: t("Search notes...", "Notizen durchsuchen..."),
		reminder: t("Find reminders...", "Erinnerungen durchsuchen..."),
	}
	const detail = m.route.page === "person"
	return h.section.children(
		m.route.page === "person" ? null : h.h1.children(title[kind]),
		h.div.class("toolbar").children(
			detail
				? h.details
						.class("switcher")
						.children(
							h.summary
								.attr("aria-label", title[kind])
								.children(
									icon(h, kind === "note" ? "file-earmark-text" : "bell"),
									h.span.children(title[kind]),
								),
							h.div
								.class("menu")
								.children(
									button(
										title.note,
										go(`people/${m.route.id}?tab=notes`),
										testIds.person.notesTab,
									),
									button(
										title.reminder,
										go(`people/${m.route.id}?tab=reminders`),
										testIds.person.remindersTab,
									),
								),
						)
				: null,
			h.div.class("search").children(
				icon(h, "search"),
				h.input
					.attr("type", "search")
					.onMount(QuickSearch({}))
					.attr("aria-label", t("Search", "Suchen"))
					.attr(
						"placeholder",
						detail ? t("Search...", "Suchen...") : placeholder[kind],
					)
					.prop("value", m.query)
					.on("input", ({ value }) => Message.Search({ query: value })),
				h.details.children(
					h.summary
						.attr("aria-label", t("Filter", "Filtern"))
						.children(icon(h, "sliders")),
					h.div.class("menu").children(
						tags.length
							? h.select
									.attr("aria-label", t("Lists", "Listen"))
									.on("change", ({ value }) => Message.Tag({ tag: value }))
									.children(
										h.option
											.attr("value", "")
											.children(t("All lists", "Alle Listen")),
										tags.map(tag =>
											h.option
												.key(tag)
												.attr("value", tag)
												.prop("selected", tag === m.tag)
												.children(tag),
										),
									)
							: null,
						h.div.class("filters").children(
							kind === "person" && people.length
								? button(
										m.tag
											? t("Edit list", "Liste ändern")
											: t("New list", "Neue Liste"),
										Message.List({
											list: {
												name: m.tag.slice(1),
												oldTag: m.tag,
												selected: people
													.filter(p =>
														extractHashtags(p.content).includes(m.tag),
													)
													.map(p => p.id),
											},
										}),
									)
								: null,
							filters.map(filter =>
								button(
									labels[filter],
									Message.Filter({ filter }),
									undefined,
									filter === m.filter ? "current" : "",
								).key(filter),
							),
							kind === "person"
								? button(
										m.alphabetical ? "A–Z" : t("Recent", "Zuletzt"),
										Message.Sort(),
									)
								: null,
						),
					),
				),
			),
			kind === "person" || people.length
				? h.button
						.class("primary new")
						.attr("aria-label", add[kind])
						.attr("data-testid", testIds[kind].newButton)
						.on("click", create)
						.children(
							icon(h, "plus-lg"),
							h.span.children(
								kind === "person" ? t("New Person", "Neue Person") : add[kind],
							),
						)
				: button(add.person, go("people")),
		),
		rows.length
			? h.div.children(rows.map(e => row(ui, e)))
			: kind !== "person" && !m.query && m.filter === "active"
				? h.div
						.class("first journal")
						.children(
							h.div.children(
								icon(h, kind === "note" ? "file-earmark-text" : "bell-fill"),
							),
							h.h2.children(
								kind === "note"
									? t(
											"Notes for what to remember",
											"Notizen für das, woran man sich erinnern möchte",
										)
									: t(
											"Reminders to reach out",
											"Erinnerungen, um Kontakt aufzunehmen",
										),
							),
							h.p.children(
								kind === "note"
									? t(
											"Notes are where you journal what you want to remember about someone.",
											"Notizen sind der Ort, an dem du aufschreibst, woran du dich über jemanden erinnern möchtest.",
										)
									: t(
											"Reminders help you stay connected and remember to reach out.",
											"Erinnerungen helfen dir, in Kontakt zu bleiben und daran zu denken, dich zu melden.",
										),
							),
						)
				: h.p
						.class("empty")
						.children(
							m.query
								? t("No matches", "Keine Treffer")
								: t("Nothing here yet", "Noch keine Einträge"),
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
function row(ui: UI, e: Entry) {
	const { h, m, button, run, go, edit, t, people } = ui
	const { kind, id, personId } = e
	const person = kind === "person"
	const reminder = kind === "reminder"
	const ids = testIds[kind]
	const name = people.find(p => p.id === personId)?.name
	const open = m.expanded === id
	const toggle = Message.Expand({ id })
	const detail = go(`people/${id}`)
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
			!e.deleted
				? h.button
						.class("right-swipe")
						.attr("inert", "")
						.on("click", secondary)
						.children(
							icon(
								h,
								person ? "file-earmark-text" : reminder ? "check-lg" : "pin",
							),
							person
								? t("Note", "Notiz")
								: reminder
									? e.done
										? t("Reopen", "Öffnen")
										: t("Done", "Erledigt")
									: e.pinned
										? t("Unpin", "Lösen")
										: t("Pin", "Anheften"),
						)
				: null,
			!e.deleted && !(person && e.shared)
				? h.button
						.class("left-swipe")
						.attr("inert", "")
						.on(
							"click",
							person
								? Message.Confirm({
										action: Action.Delete({
											kind,
											id,
											personId,
											deleted: true,
										}),
									})
								: run(Action.Delete({ kind, id, personId, deleted: true })),
						)
						.children(icon(h, "trash"), t("Delete", "Löschen"))
				: null,
			h.div.class("front").children(
				person
					? h.div.class("entry").children(
							h.button
								.attr("aria-label", e.name)
								.on("click", detail)
								.children(
									e.images.length
										? photo(h, e.images[0], 96)
										: h.span.class("initial").children(e.name.slice(0, 1)),
								),
							h.div.class("identity").children(
								h.button.on("click", detail).children(e.name),
								h.small.children(relativeTime(ui, e.updated)),
								h.button
									.class("summary")
									.attr("aria-expanded", open ? "true" : "false")
									.attr("aria-label", t("Actions", "Aktionen"))
									.on("click", toggle)
									.children(
										h.span.class(open ? "full" : "preview").children(e.content),
									),
							),
						)
					: h.button
							.class("entry")
							.on("click", toggle)
							.children(
								h.span.children(
									m.route.page !== "person"
										? h.small.children(name ?? "")
										: null,
									reminder
										? h.strong
												.class(e.date <= m.today && !e.done ? "due" : "")
												.children(
													e.date,
													e.unit ? ` ↻ ${e.interval} ${e.unit}` : "",
												)
										: null,
									h.span
										.class(open ? "full" : "preview")
										.attr(
											"data-testid",
											reminder ? testIds.reminder.text : testIds.note.content,
										)
										.children(
											e.pinned ? "★ " : "",
											open && kind === "note"
												? t("Collapse note", "Notiz einklappen")
												: kind === "note"
													? markdown(h, e.content, true)
													: e.content,
										),
								),
							),
				open && kind === "note" ? markdown(h, e.content) : null,
				!person && e.images.length
					? h.div.children(
							e.images
								.slice(0, open ? 10 : 1)
								.map(i => photo(h, i, open ? 640 : 96)),
						)
					: null,
				open
					? h.div.class("actions").children(
							e.deleted
								? restore(ui, e)
								: person
									? [
											button(t("Note", "Notiz"), secondary),
											button(
												t("Reminder", "Erinnerung"),
												edit(blank("reminder", id, m.today)),
											),
											button(t("Person", "Person"), detail),
											e.shared ? leave(ui, id) : remove(ui, e),
										]
									: [
											reminder
												? button(
														e.done
															? t("Reopen", "Öffnen")
															: t("Done", "Erledigt"),
														run(
															Action.Complete({
																id,
																personId,
																done: !e.done,
															}),
														),
														testIds.reminder.doneToggle,
													)
												: button(
														e.pinned
															? t("Unpin", "Lösen")
															: t("Pin", "Anheften"),
														run(
															Action.Pin({ id, personId, pinned: !e.pinned }),
														),
														testIds.note.pinButton,
													),
											button(t("Edit", "Bearbeiten"), edit(e), ids.editButton),
											remove(ui, e),
											m.route.page !== "person"
												? button(
														name ?? "",
														go(`people/${personId}?tab=${kind}s`),
													)
												: null,
										],
						)
					: null,
			),
		)
}

function editor(ui: UI, d: Draft) {
	const { h, t, m, button, run, edit, people, add } = ui
	const change = (patch: Partial<Draft>) => edit({ ...d, ...patch })
	const person = d.kind === "person"
	const reminder = d.kind === "reminder"
	const ids = testIds[d.kind]
	return h.form
		.class("panel")
		.on("submit", run(Action.Save({ draft: d })), { preventDefault: true })
		.children(
			h.h1
				.attr("id", "editor-title")
				.children(
					d.id
						? t("Edit", "Bearbeiten")
						: person
							? t("New Person", "Neue Person")
							: add[d.kind],
				),
			person && !d.id
				? h.small.children(
						t(
							"Add a new Person to Tilly",
							"Füge eine neue Person zu Tilly hinzu",
						),
					)
				: null,
			person
				? h.label.children(
						"Avatar",
						h.span.class("upload").children(
							d.images.length
								? photo(h, d.images[0], 96)
								: h.span.class("initial").children(d.name.slice(0, 1) || "?"),
							h.span.children(
								d.attachments[0]?.name ?? t("Upload Image", "Bild hochladen"),
							),
							h.input
								.attr("type", "file")
								.attr("accept", "image/*")
								.on("change", ({ files }) =>
									change({ attachments: files.slice(0, 1) }),
								),
						),
					)
				: null,
			person && d.images.length
				? button(
						t("Remove", "Entfernen"),
						change({ images: [], removed: d.images }),
					)
				: null,
			person
				? h.label.children(
						t("Name", "Name"),
						h.input
							.prop("required", true)
							.attr("data-testid", testIds.person.formNameInput)
							.attr(
								"placeholder",
								t("How do you call this person", "Wie nennst du diese Person?"),
							)
							.prop("value", d.name)
							.on("input", ({ value }) => change({ name: value })),
					)
				: !d.id && !m.route.id
					? h.label.children(
							t("Person", "Person"),
							h.select
								.prop("required", true)
								.on("change", ({ value }) => change({ personId: value }))
								.children(
									h.option.attr("value", "").children("—"),
									people.map(p =>
										h.option
											.key(p.id)
											.attr("value", p.id)
											.prop("selected", p.id === d.personId)
											.children(p.name),
									),
								),
						)
					: null,
			h.label.children(
				person
					? t("Summary", "Beschreibung")
					: reminder
						? t("Reminder", "Erinnerung")
						: t("Note", "Notiz"),
				h.textarea
					.attr(
						"placeholder",
						person
							? t(
									"A few key facts that help you find them",
									"Ein paar Fakten, die dir beim Finden helfen",
								)
							: undefined,
					)
					.attr(
						"data-testid",
						person
							? testIds.person.formSummaryInput
							: reminder
								? testIds.reminder.formTextInput
								: testIds.note.formContentInput,
					)
					.prop(
						"required",
						!person && !d.images.length && !d.attachments.length,
					)
					.prop("value", d.content)
					.on("input", ({ value }) => change({ content: value })),
			),
			!reminder && !person && ui.data.plus
				? h.div.children(
						d.images.map(id =>
							h.div.key(id).children(
								photo(h, id, 96),
								button(
									t("Remove", "Entfernen"),
									change({
										images: d.images.filter(i => i !== id),
										removed: [...d.removed, id],
									}),
								),
							),
						),
						h.label.children(
							t("Photos", "Fotos"),
							h.input
								.attr("type", "file")
								.attr("accept", "image/*")
								.prop("multiple", !person)
								.on("change", ({ files }) =>
									change({ attachments: files.slice(0, 10) }),
								),
						),
						d.attachments.map(file => file.name).join(", "),
					)
				: null,
			reminder
				? h.div.children(
						h.label.children(
							t("Due", "Fällig"),
							h.input
								.prop("required", true)
								.attr("type", "date")
								.attr("data-testid", testIds.reminder.formDueInput)
								.prop("value", d.date)
								.on("input", ({ value }) => change({ date: value })),
						),
						h.label.children(
							t("Repeat", "Wiederholen"),
							h.select
								.on("change", ({ value }) =>
									change({ unit: value as Draft["unit"] }),
								)
								.children(
									(["", "day", "week", "month", "year"] as const).map((u, i) =>
										h.option
											.key(String(i))
											.attr("value", u)
											.prop("selected", d.unit === u)
											.children(
												[
													t("Never", "Nie"),
													t("Days", "Tage"),
													t("Weeks", "Wochen"),
													t("Months", "Monate"),
													t("Years", "Jahre"),
												][i],
											),
									),
								),
						),
						d.unit
							? h.input
									.attr("aria-label", t("Interval", "Intervall"))
									.attr("type", "number")
									.attr("min", "1")
									.prop("value", d.interval)
									.on("input", ({ value }) => change({ interval: value }))
							: null,
					)
				: null,
			d.kind === "note"
				? button(
						t("Pin", "Anheften"),
						change({ pinned: !d.pinned }),
						undefined,
						d.pinned ? "current" : "",
					)
				: null,
			h.button
				.class("primary")
				.attr("type", "submit")
				.attr("data-testid", ids.formSubmit)
				.prop("disabled", m.busy)
				.children(
					person && !d.id
						? t("Create Person", "Person erstellen")
						: t("Save", "Speichern"),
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
function assistant(ui: UI) {
	const { h, m, data, t, button, run } = ui
	if (!data.signedIn)
		return h.section
			.class("first gate")
			.children(
				h.img.attr("src", "/app/icons/icon-192x192.png").attr("alt", ""),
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
		return button(
			t("Get Tilly Plus", "Tilly Plus abonnieren"),
			run(Action.Billing()),
		)
	return h.section.children(
		h.div
			.class("row")
			.children(
				h.h1.children(t("Assistant", "Assistent")),
				button(
					t("Clear chat", "Chat löschen"),
					Message.Confirm({ action: Action.Clear() }),
				),
			),
		data.chat.map((line, i) =>
			h.div
				.key(String(i))
				.class(line.user ? "mine" : "reply")
				.children(
					line.user ? h.p.children(line.text) : markdown(h, line.text),
					line.choices.map(c =>
						button(
							c.label,
							run(Action.Answer({ call: line.call, value: c.value })),
						),
					),
				),
		),
		data.chatError ? h.p.class("error").children(data.chatError) : null,
		data.generating
			? button(t("Stop", "Stopp"), run(Action.Stop()))
			: h.form
					.on("submit", run(Action.Send({ text: m.prompt })), {
						preventDefault: true,
					})
					.children(
						h.textarea
							.attr("placeholder", t("Ask Tilly…", "Frag Tilly…"))
							.prop("value", m.prompt)
							.on("input", ({ value }) => Message.Prompt({ text: value })),
						h.button
							.class("primary")
							.prop("disabled", m.busy || !m.online || !m.prompt.trim())
							.children(t("Send", "Senden")),
					),
	)
}

function settings(ui: UI) {
	const { h, m, data, t, button, run } = ui
	const p = m.profile ?? {
		name: data.profile,
		locale: data.locale,
		time: data.time,
		timezone: data.timezone,
	}
	return h.section.class("settings").children(
		h.h1.children(t("Settings", "Einstellungen")),
		h.div
			.attr("data-syntwin-hidden", "")
			.class("panel")
			.children(
				h.h2.children(t("Account", "Konto")),
				data.signedIn
					? [
							button(t("Account", "Konto"), run(Action.Account())),
							button(
								t("Sign out", "Abmelden"),
								Message.Confirm({ action: Action.SignOut() }),
							),
						]
					: [
							h.small.children(
								t(
									"Sign in to sync your data, manage your account, and access subscription features.",
									"Melde dich an, um deine Daten zu synchronisieren, dein Konto zu verwalten und Abofunktionen zu nutzen.",
								),
							),
							h.strong.children("Status"),
							h.small.children(t("Not signed in", "Nicht angemeldet")),
							authButtons(ui),
						],
			),
		h.form
			.class("panel")
			.on("submit", run(Action.Profile(p)), { preventDefault: true })
			.children(
				h.h2.children(t("About You", "Über dich")),
				h.small.children(
					t(
						"Update your personal information.",
						"Aktualisiere deine persönlichen Angaben.",
					),
				),
				h.label.children(
					t("Display Name", "Anzeigename"),
					h.input
						.prop("value", p.name)
						.on("input", ({ value }) =>
							Message.Settings({ profile: { ...p, name: value } }),
						),
				),
				h.h2.children(t("Language", "Sprache")),
				h.small.children(
					t(
						"Choose your preferred language.",
						"Wähle deine bevorzugte Sprache.",
					),
				),
				h.label.children(
					t("Language", "Sprache"),
					h.select
						.on("change", ({ value }) =>
							Message.Settings({
								profile: { ...p, locale: value === "de" ? "de" : "en" },
							}),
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
				h.label.children(
					t("Notification time", "Benachrichtigungszeit"),
					h.input
						.attr("type", "time")
						.prop("value", p.time)
						.on("input", ({ value }) =>
							Message.Settings({ profile: { ...p, time: value } }),
						),
				),
				h.label.children(
					t("Time zone", "Zeitzone"),
					h.input
						.prop("value", p.timezone)
						.on("input", ({ value }) =>
							Message.Settings({ profile: { ...p, timezone: value } }),
						),
				),
				h.button
					.class("primary")
					.prop("disabled", m.busy)
					.children(t("Save", "Speichern")),
			),
		data.signedIn
			? h.div
					.class("panel")
					.attr("data-syntwin-hidden", "")
					.children(
						button(
							t("Enable notifications", "Benachrichtigungen aktivieren"),
							run(Action.EnablePush()),
						),
						data.devices.map(d =>
							h.div.key(d.endpoint).children(
								button(
									`${d.name} · ${d.enabled ? t("On", "An") : t("Off", "Aus")}`,
									run(Action.ToggleDevice({ endpoint: d.endpoint })),
								),
								button("Test", run(Action.TestPush({ endpoint: d.endpoint }))),
								button(
									t("Remove", "Entfernen"),
									Message.Confirm({
										action: Action.RemoveDevice({ endpoint: d.endpoint }),
									}),
								),
							),
						),
					)
			: null,
		h.div
			.class("panel")
			.attr("data-syntwin-readonly", "")
			.children(
				button(
					t("Download backup", "Sicherung herunterladen"),
					run(Action.Export()),
				),
				h.label.children(
					t("Import backup", "Sicherung importieren"),
					h.input
						.attr("type", "file")
						.attr("accept", ".json")
						.on("change", ({ files }) =>
							files[0]
								? Message.Confirm({ action: Action.Import({ file: files[0] }) })
								: undefined,
						),
				),
				button(
					t("Delete all data", "Alle Daten löschen"),
					Message.Confirm({ action: Action.Erase() }),
					undefined,
					"danger",
				),
			),
		PUBLIC_SYNTWIN_ENABLED && PUBLIC_SYNTWIN_ROOM_ID
			? h.button
					.attr("data-syntwin-open", "")
					.prop("disabled", !m.online)
					.children(
						t("Talk to Carl's AI twin", "Mit Carls KI-Zwilling sprechen"),
					)
			: null,
		h.a
			.attr("href", `/${data.locale}/feedback`)
			.children(t("Feedback", "Feedback")),
		h.a
			.attr("href", `/${data.locale}/privacy`)
			.children(t("Privacy", "Datenschutz")),
	)
}
