import { Effect } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { Action, Message, blank, visible, type Model, type Kind } from "./model"
import { QuickSearch } from "./motion"
import { windowed } from "./windowed"
import { type UI, icon } from "./view"
import "./lists.css"

const DismissMenu = Mount.make("List menu", {}, (menu: HTMLDetailsElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		function close() {
			menu.open = false
			menu.querySelector("summary")?.focus()
		}
		function outside(event: Event) {
			if (menu.open && !event.composedPath().includes(menu)) menu.open = false
		}
		document.addEventListener("click", outside, { signal, capture: true })
		document.addEventListener("focusin", outside, { signal })
		document.addEventListener(
			"keydown",
			event => {
				if (menu.open && event.key === "Escape" && !event.isComposing) {
					event.preventDefault()
					close()
				}
			},
			{ signal },
		)
		menu.addEventListener(
			"click",
			event => {
				if (event.target instanceof Element && event.target.closest("button"))
					close()
			},
			{ signal },
		)
		menu.addEventListener("change", close, { signal })
		return Effect.sync(() => controller.abort())
	}),
)

export function listEditor(
	{ h, t, button, run, people, m }: UI,
	list: NonNullable<Model["list"]>,
) {
	const selected = new Set(list.selected)
	const query = list.search?.trim().toLocaleLowerCase()
	const matches = query
		? people.filter(p => p.name.toLocaleLowerCase().includes(query))
		: people
	return h.form
		.class("panel list-editor")
		.on("submit", run(Action.SaveList({ list })), { preventDefault: true })
		.children(
			h.h1.children(
				list.oldTag
					? t("Edit list", "Liste ändern")
					: t("New list", "Neue Liste"),
			),
			h.label.children(
				t("List name", "Listenname"),
				h.input
					.prop("required", true)
					.prop("value", list.name)
					.on("input", ({ value }) =>
						Message.List({ list: { ...list, name: value } }),
					),
			),
			h.p.children(
				t(
					"Select people for this list.",
					"Wähle Personen für diese Liste aus.",
				),
			),
			h.input
				.attr("type", "search")
				.attr("aria-label", t("Search people", "Personen suchen"))
				.attr("placeholder", t("Search people", "Personen suchen"))
				.prop("value", list.search ?? "")
				.on("input", ({ value }) =>
					Message.List({ list: { ...list, search: value } }),
				),
			h.div.class("list-members").children(
				matches.length
					? matches.map(p => {
							const checked = selected.has(p.id)
							return h.label
								.key(p.id)
								.class("list-member")
								.children(
									h.input
										.attr("type", "checkbox")
										.prop("disabled", m.busy)
										.prop("checked", checked)
										.on("change", () =>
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
						})
					: h.p
							.attr("role", "status")
							.children(t("No matches", "Keine Treffer")),
			),
			button(t("Cancel", "Abbrechen"), Message.List({ list: null })),
			h.button
				.class("primary")
				.prop("disabled", m.busy || (!list.oldTag && !list.selected.length))
				.children(t("Save", "Speichern")),
		)
}
function personTabs({ h, m, data, t, title, go }: UI, count: number) {
	const { tab, id } = m.route
	const due = data.entries.some(
		e =>
			e.kind === "reminder" &&
			e.personId === id &&
			!e.deleted &&
			!e.done &&
			e.date <= m.today,
	)
	const tabs = (["note", "reminder"] as const).map(kind => {
		const total =
			kind === tab
				? count
				: visible({ ...m, filter: m.otherTabFilter }, kind).length
		const label = `${title[kind]} (${total})`
		const hasDue = kind === "reminder" && due
		return {
			kind,
			label,
			hasDue,
			accessible: hasDue
				? `${label}, ${t("Reminders due", "Erinnerungen fällig")}`
				: label,
		}
	})
	const current = tab === "reminder" ? tabs[1] : tabs[0]
	return h.details
		.class("switcher")
		.onMount(DismissMenu({}))
		.children(
			h.summary
				.attr("aria-label", current.accessible)
				.class(current.hasDue ? "has-due" : "")
				.children(
					icon(h, tab === "note" ? "file-earmark-text" : "bell"),
					h.span.children(current.label),
				),
			h.div.class("menu").children(
				tabs.map(({ kind, label, hasDue, accessible }) =>
					h.button
						.key(kind)
						.attr("type", "button")
						.prop("disabled", m.busy)
						.attr("aria-label", accessible)
						.attr("aria-current", tab === kind ? "page" : undefined)
						.attr(
							"data-testid",
							kind === "note"
								? testIds.person.notesTab
								: testIds.person.remindersTab,
						)
						.class(hasDue ? "has-due" : "")
						.on("click", go(`people/${id}?tab=${kind}s`))
						.children(
							icon(h, kind === "note" ? "file-earmark-text" : "bell"),
							label,
						),
				),
			),
		)
}

function listOptions({ h, m, t, button, people }: UI) {
	const tags = new Set(people.flatMap(p => extractHashtags(p.content)))
	if (m.tag) tags.add(m.tag)
	return h.div.class("list-options").children(
		h.label.children(
			t("Lists", "Listen"),
			h.select
				.on("change", ({ value }) => Message.Tag({ tag: value }))
				.children(
					h.option
						.attr("value", "")
						.prop("selected", !m.tag)
						.children(t("All lists", "Alle Listen")),
					[...tags].sort().map(tag =>
						h.option
							.key(tag)
							.attr("value", tag)
							.prop("selected", tag === m.tag)
							.children(tag),
					),
				),
		),
		m.tag
			? button(
					t("Edit list", "Liste ändern"),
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
		button(
			t("New list", "Neue Liste"),
			Message.List({ list: { name: "", oldTag: "", selected: [] } }),
		),
	)
}

function filterMenu(ui: UI, kind: Kind) {
	const { h, m, t, button, people } = ui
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
	const active =
		m.tag || m.filter !== "active" || (kind === "person" && m.alphabetical)
	return h.details.onMount(DismissMenu({})).children(
		h.summary
			.class(active ? "filter-active" : "")
			.attr("aria-label", t("Filter", "Filtern"))
			.children(icon(h, "sliders")),
		h.div.class("menu list-filters").children(
			h.fieldset.children(
				h.legend.children("Status"),
				filters.map(filter =>
					button(labels[filter], Message.Filter({ filter }))
						.key(filter)
						.attr("aria-pressed", m.filter === filter ? "true" : "false"),
				),
			),
			kind === "person"
				? h.fieldset.children(
						h.legend.children(t("Sort by", "Sortieren nach")),
						[false, true].map(alphabetical =>
							h.button
								.key(String(alphabetical))
								.attr("type", "button")
								.attr(
									"aria-pressed",
									m.alphabetical === alphabetical ? "true" : "false",
								)
								.prop("disabled", m.busy)
								.on("click", () =>
									alphabetical === m.alphabetical ? undefined : Message.Sort(),
								)
								.children(
									alphabetical
										? t("Alphabetical", "Alphabetisch")
										: t("Recent", "Zuletzt"),
								),
						),
					)
				: null,
			m.route.page !== "person" && people.length ? listOptions(ui) : null,
		),
	)
}

function emptyResults({ h, m, t, button }: UI, kind: Kind) {
	const query = m.query.trim()
	const deleted = {
		person: t("No deleted people", "Keine gelöschten Personen"),
		note: t("No deleted notes", "Keine gelöschten Notizen"),
		reminder: t("No deleted reminders", "Keine gelöschten Erinnerungen"),
	}
	const active = {
		person: t("No people", "Keine Personen"),
		note: t("No notes", "Keine Notizen"),
		reminder:
			!m.tag &&
			m.data?.entries.some(
				e =>
					e.kind === "reminder" &&
					e.done &&
					!e.deleted &&
					(m.route.page !== "person" || e.personId === m.route.id),
			)
				? t("All caught up", "Alles erledigt")
				: t("No active reminders", "Keine aktiven Erinnerungen"),
	}
	const message = query
		? t(`No matches for “${query}”`, `Keine Treffer für „${query}“`)
		: m.filter === "deleted"
			? deleted[kind]
			: m.filter === "done"
				? t("No completed reminders", "Keine erledigten Erinnerungen")
				: active[kind]
	return h.div
		.class("empty list-empty")
		.children(
			h.h2
				.attr("role", "status")
				.children(message, m.tag ? ` in ${m.tag}` : ""),
			query
				? button(
						t("Clear search", "Suche löschen"),
						Message.Search({ query: "" }),
					)
				: m.tag
					? button(
							t("Show all lists", "Alle Listen anzeigen"),
							Message.Tag({ tag: "" }),
						)
					: m.filter !== "active"
						? button(
								t("Show active", "Aktive anzeigen"),
								Message.Filter({ filter: "active" }),
							)
						: button(
								t("Show deleted people", "Gelöschte Personen anzeigen"),
								Message.Filter({ filter: "deleted" }),
							),
		)
}

export function list(ui: UI, kind: Kind) {
	const { h, m, t, button, title, add, edit, people, go } = ui
	const rows = visible(m, kind)
	const create = edit(blank(kind, m.route.id, m.today))
	const filtered = m.query.trim() || m.tag || m.filter !== "active"
	if (
		kind === "person" &&
		!filtered &&
		!ui.data.entries.some(e => e.kind === "person")
	)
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
	const owner = detail ? people.find(p => p.id === m.route.id) : undefined
	const empty =
		!filtered &&
		!ui.data.entries.some(
			e => e.kind === kind && (!detail || e.personId === m.route.id),
		)
	return h.section.children(
		m.route.page === "person" ? null : h.h1.children(title[kind]),
		kind === "note" && !detail && empty
			? null
			: h.div.class("toolbar").children(
					detail ? personTabs(ui, rows.length) : null,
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
						filterMenu(ui, kind),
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
										kind === "person"
											? t("New Person", "Neue Person")
											: add[kind],
									),
								)
						: button(add.person, go("people")),
				),
		rows.length
			? windowed(ui, rows)
			: kind !== "person" && empty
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
							owner
								? button(
										kind === "note"
											? t(
													`Add note to ${owner.name}`,
													`Notiz für ${owner.name} hinzufügen`,
												)
											: t(
													`Add reminder for ${owner.name}`,
													`Erinnerung für ${owner.name} hinzufügen`,
												),
										create,
										undefined,
										"primary",
									)
								: null,
						)
				: emptyResults(ui, kind),
	)
}
