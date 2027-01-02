import { Result } from "effect"
import { type Html, Markdown, MarkdownParser } from "effect/ui/html"
import {
	PUBLIC_SYNTWIN_ENABLED,
	PUBLIC_SYNTWIN_ROOM_ID,
} from "#shared/public-env"
import { testIds } from "#shared/lib/test-ids"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { Photo } from "./media"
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
function markdown(h: H, text: string) {
	let parsed = MarkdownParser.parseMarkdown(text)
	if (Result.isFailure(parsed)) return h.p.children(text)
	return Markdown.view(h, parsed.success, {
		views: {
			// Don't load remote images embedded in shared notes or model output.
			Image: (h, image) => h.span.children(image.alt),
			Link: (h, link, content) =>
				h.a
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
				msg._tag === "Run" && msg.action._tag === "SignIn" ? "" : undefined,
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

const icons = {
	people:
		"M16 20v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 3 4.5V20",
	notes:
		"M6 3h12a2 2 0 0 1 2 2v10l-6 6H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 21v-6h6M8 8h8M8 12h5",
	reminders:
		"M5 10a7 7 0 0 1 14 0c0 3 1 5 2 7H3c1-2 2-4 2-7ZM10 20a2.5 2.5 0 0 0 4 0",
	assistant: "M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6",
	settings:
		"M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
}

function navigation({ h, m, t, title, go }: UI, due: number) {
	let current = m.route.page === "person" ? "people" : m.route.page
	let tabs = [
		["people", title.person, testIds.nav.peopleTab],
		["notes", title.note],
		["reminders", title.reminder, testIds.nav.remindersTab],
		["assistant", t("Assistant", "Assistent")],
		["settings", t("Settings", "Einstellungen")],
	] as const
	return h.nav
		.attr("aria-label", t("Main navigation", "Hauptnavigation"))
		.children(
			tabs.map(([to, label, id]) =>
				h.button
					.key(to)
					.attr("type", "button")
					.attr("data-testid", id)
					.attr("aria-current", current === to ? "page" : undefined)
					.class(current === to ? "current" : "")
					.on("click", go(to))
					.children(
						h.svg
							.attrs({
								viewBox: "0 0 24 24",
								fill: "none",
								stroke: "currentColor",
								"stroke-width": "1.8",
								"stroke-linecap": "round",
								"stroke-linejoin": "round",
								"aria-hidden": "true",
							})
							.children(h.path.attr("d", icons[to])),
						label,
						to === "reminders" && due
							? h.span.class("badge").children(String(due))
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
		h.header.children(
			h.img.attr("src", "/app/icons/icon-192x192.png").attr("alt", ""),
			h.strong.children("Tilly"),
			h.small.children(
				!m.online
					? t("Offline", "Offline")
					: data.signedIn
						? data.profile
						: t("On this device", "Auf diesem Gerät"),
			),
			m.updateReady
				? button(t("Update", "Aktualisieren"), run(Action.Upgrade()))
				: null,
		),
		welcome ? null : navigation(ui, due),
		m.error ? h.p.class("error").attr("role", "alert").children(m.error) : null,
		m.notice
			? h.p
					.class("notice")
					.attr("role", "status")
					.attr("data-syntwin-hidden", "")
					.children(m.notice)
			: null,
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
					? editor(ui, m.draft)
					: screen(ui),
	)
}

function screen(ui: UI) {
	const { h, m, t, button, run, go, data, title, edit } = ui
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
					p.images.map(i => photo(h, i, 96)),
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
				p.deleted
					? null
					: h.div.children(
							button(
								title.note,
								go(`people/${id}?tab=notes`),
								testIds.person.notesTab,
								tab === "note" ? "current" : "",
							),
							button(
								title.reminder,
								go(`people/${id}?tab=reminders`),
								testIds.person.remindersTab,
								tab === "reminder" ? "current" : "",
							),
							list(ui, tab),
						),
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
	return h.section.children(
		h.div
			.class("row")
			.children(
				m.route.page === "person" ? null : h.h1.children(title[kind]),
				kind === "person" || people.length
					? button(
							add[kind],
							edit(blank(kind, m.route.id, m.today)),
							testIds[kind].newButton,
							"primary",
						)
					: button(add.person, go("people")),
			),
		h.input
			.attr("type", "search")
			.attr("aria-label", t("Search", "Suchen"))
			.attr(
				"placeholder",
				t("Search by name, text or #tag", "Nach Name, Text oder #Tag suchen"),
			)
			.prop("value", m.query)
			.on("input", ({ value }) => Message.Search({ query: value })),
		tags.length
			? h.select
					.attr("aria-label", t("Lists", "Listen"))
					.on("change", ({ value }) => Message.Tag({ tag: value }))
					.children(
						h.option.attr("value", "").children(t("All lists", "Alle Listen")),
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
									.filter(p => extractHashtags(p.content).includes(m.tag))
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
		rows.length
			? h.div.children(rows.map(e => row(ui, e)))
			: h.p
					.class("empty")
					.children(
						m.query
							? t("No matches", "Keine Treffer")
							: t("Nothing here yet", "Noch keine Einträge"),
					),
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
	const toggle = person ? go(`people/${id}`) : Message.Expand({ id })
	return h.article
		.key(id)
		.attr("data-testid", ids.listItem)
		.attr(`data-${kind}-id`, id)
		.attr(
			`data-${kind}-status`,
			e.deleted ? "deleted" : e.done ? "done" : "active",
		)
		.children(
			h.button
				.class("entry")
				.on("click", toggle)
				.children(
					person && e.images.length
						? photo(h, e.images[0], 96)
						: person
							? h.span
									.class("initial")
									.children(e.name.slice(0, 1).toUpperCase())
							: null,
					h.span.children(
						person
							? h.strong.children(e.name)
							: m.route.page !== "person"
								? h.small.children(name ?? "")
								: null,
						reminder
							? h.strong
									.class(e.date <= m.today && !e.done ? "due" : "")
									.children(e.date, e.unit ? ` ↻ ${e.interval} ${e.unit}` : "")
							: null,
						h.span
							.class(open ? "full" : "preview")
							.attr(
								"data-testid",
								reminder
									? testIds.reminder.text
									: person
										? undefined
										: testIds.note.content,
							)
							.children(
								e.pinned ? "★ " : "",
								open && kind === "note"
									? t("Collapse note", "Notiz einklappen")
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
				? h.div
						.class("actions")
						.children(
							e.deleted
								? restore(ui, e)
								: [
										reminder
											? button(
													e.done
														? t("Reopen", "Öffnen")
														: t("Done", "Erledigt"),
													run(Action.Complete({ id, personId, done: !e.done })),
													testIds.reminder.doneToggle,
												)
											: button(
													e.pinned ? t("Unpin", "Lösen") : t("Pin", "Anheften"),
													run(Action.Pin({ id, personId, pinned: !e.pinned })),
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
			h.h1.children(d.id ? t("Edit", "Bearbeiten") : add[d.kind]),
			person
				? h.label.children(
						t("Name", "Name"),
						h.input
							.prop("required", true)
							.attr("data-testid", testIds.person.formNameInput)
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
			!reminder && (person || ui.data.plus)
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
								.on("change", ({ files }) => Message.Files({ files })),
						),
						d.attachments.join(", "),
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
			button(t("Cancel", "Abbrechen"), edit(null)),
			h.button
				.class("primary")
				.attr("type", "submit")
				.attr("data-testid", ids.formSubmit)
				.prop("disabled", m.busy)
				.children(t("Save", "Speichern")),
		)
}

function assistant({ h, m, data, t, button, run }: UI) {
	if (!data.signedIn)
		return button(
			t("Sign in to chat", "Zum Chat anmelden"),
			run(Action.SignIn()),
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

function settings({ h, m, data, t, button, run }: UI) {
	const p = m.profile ?? {
		name: data.profile,
		locale: data.locale,
		time: data.time,
		timezone: data.timezone,
	}
	return h.section.children(
		h.h1.children(t("Settings", "Einstellungen")),
		h.div
			.attr("data-syntwin-hidden", "")
			.class("panel")
			.children(
				data.signedIn
					? [
							button(t("Account", "Konto"), run(Action.Account())),
							button(
								t("Sign out", "Abmelden"),
								Message.Confirm({ action: Action.SignOut() }),
							),
						]
					: button(
							t("Sign in to sync", "Zum Synchronisieren anmelden"),
							run(Action.SignIn()),
						),
			),
		h.form
			.class("panel")
			.on("submit", run(Action.Profile(p)), { preventDefault: true })
			.children(
				h.label.children(
					"Name",
					h.input
						.prop("value", p.name)
						.on("input", ({ value }) =>
							Message.Settings({ profile: { ...p, name: value } }),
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
