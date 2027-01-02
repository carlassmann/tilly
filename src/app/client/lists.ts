import { Effect } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { Action, Message, blank, visible, type Model, type Kind } from "./model"
import { QuickSearch } from "./motion"
import { windowed } from "./windowed"
import { type UI, icon, photo } from "./view"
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
		function position() {
			if (!menu.open) return
			const trigger = menu.querySelector("summary")?.getBoundingClientRect()
			const popup = menu.querySelector<HTMLElement>(".menu")
			if (!trigger || !popup) return
			const below = window.innerHeight - trigger.bottom - 12
			const above = trigger.top - 12
			const flip = below < popup.scrollHeight && above > below
			popup.classList.toggle("above", flip)
			popup.style.maxHeight = `${Math.max(44, flip ? above : below)}px`
		}
		menu.addEventListener("toggle", position, { signal })
		window.addEventListener("resize", position, { signal })
		menu.addEventListener(
			"keydown",
			event => {
				if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
				event.preventDefault()
				menu.open = true
				const items = [
					...menu.querySelectorAll<HTMLButtonElement>("button:enabled"),
				]
				const current = items.findIndex(item => item === document.activeElement)
				const next =
					event.key === "ArrowDown"
						? current + 1
						: (current <= 0 ? items.length : current) - 1
				items[next % items.length]?.focus()
			},
			{ signal },
		)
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
				if (
					event.target instanceof Element &&
					event.target.closest("button:not([role=menuitemradio])")
				)
					close()
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

export function listEditor(
	{ h, t, run, people, m }: UI,
	list: NonNullable<Model["list"]>,
) {
	const selected = new Set(list.selected)
	const tag = list.oldTag
	const query = list.search?.trim().toLocaleLowerCase()
	const matches = query
		? people.filter(p => p.name.toLocaleLowerCase().includes(query))
		: people
	return h.form
		.class("panel list-editor")
		.on("submit", run(Action.SaveList({ list })), { preventDefault: true })
		.children(
			h.h1.children(
				tag
					? t(`Edit ${tag} List`, `Liste ${tag} bearbeiten`)
					: t("Create New List", "Neue Liste erstellen"),
			),
			h.p.children(
				tag
					? t(
							"Manage people in this list and rename it",
							"Verwalte Personen in dieser Liste und benenne sie um",
						)
					: t(
							"Create a list to organize people.",
							"Erstelle eine Liste, um Personen zu organisieren.",
						),
			),
			h.label.class("list-name").children(
				t("List name", "Listenname"),
				h.input
					.attr("placeholder", t("family", "familie"))
					.attr("pattern", "[a-z0-9_]+")
					.prop("required", true)
					.prop("value", list.name)
					.on("input", ({ value }) =>
						Message.List({ list: { ...list, name: value.toLowerCase() } }),
					),
			),
			h.p.children(
				t(
					"Lowercase alphanumeric and underscores only",
					"Nur Kleinbuchstaben, Zahlen und Unterstriche",
				),
			),
			h.label
				.attr("for", "list-member-search")
				.children(t("Select people", "Personen auswählen")),
			h.input
				.attr("id", "list-member-search")
				.attr("type", "search")
				.attr("aria-label", t("Search people", "Personen suchen"))
				.attr("placeholder", t("Search people...", "Personen suchen..."))
				.prop("value", list.search ?? "")
				.on("input", ({ value }) =>
					Message.List({ list: { ...list, search: value } }),
				),
			h.div.class("list-members").children(
				matches.length
					? matches.map(p => {
							const checked = selected.has(p.id)
							return h.button
								.key(p.id)
								.class("list-member")
								.attr("type", "button")
								.prop("disabled", m.busy)
								.attr("aria-pressed", checked ? "true" : "false")
								.on("click", () =>
									Message.List({
										list: {
											...list,
											selected: checked
												? list.selected.filter(id => id !== p.id)
												: [...list.selected, p.id],
										},
									}),
								)
								.children(
									h.span.children(checked ? icon(h, "check-lg") : null),
									p.images[0]
										? photo(h, p.images[0], 96)
										: h.span.class("initial").children(p.name.slice(0, 1)),
									p.name,
								)
						})
					: h.p
							.attr("role", "status")
							.children(t("No people found", "Keine Personen gefunden")),
			),
			h.div.class("list-actions").children(
				tag
					? h.button
							.attr("type", "button")
							.class("danger")
							.prop("disabled", m.busy)
							.on(
								"click",
								Message.Confirm({
									action: Action.SaveList({
										list: { ...list, name: tag.slice(1), selected: [] },
									}),
								}),
							)
							.children(t("Delete list", "Liste löschen"))
					: null,
				h.button
					.class("primary")
					.prop("disabled", m.busy || !list.selected.length)
					.children(
						m.busy ? t("Saving...", "Speichern...") : t("Save", "Speichern"),
					),
			),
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
		const label = `${kind === "reminder" ? t("Reminder", "Erinnerungen") : title[kind]} (${total})`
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
			h.div
				.class("menu")
				.attr("role", "menu")
				.children(
					tabs.map(({ kind, label, hasDue, accessible }) =>
						h.button
							.key(kind)
							.attr("type", "button")
							.attr("role", "menuitem")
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

function option(ui: UI, label: string, checked: boolean, message: Message) {
	const { h, m } = ui
	return h.button
		.attr("type", "button")
		.attr("role", "menuitemradio")
		.attr("aria-checked", checked ? "true" : "false")
		.prop("disabled", m.busy)
		.on("click", () => (checked ? undefined : message))
		.children(label, checked ? icon(h, "check-lg") : null)
}

function listOptions(ui: UI) {
	const { h, m, t, button, people } = ui
	const tags = new Map<string, number>()
	for (const person of people) {
		for (const tag of extractHashtags(person.content))
			tags.set(tag, (tags.get(tag) ?? 0) + 1)
	}
	return h.div.class("list-options").children(
		h.div.class("menu-label").children(t("Lists", "Listen")),
		m.tag
			? button(
					t(`Edit ${m.tag}`, `${m.tag} bearbeiten`),
					Message.List({
						list: {
							name: m.tag.slice(1),
							oldTag: m.tag,
							selected: people
								.filter(p => extractHashtags(p.content).includes(m.tag))
								.map(p => p.id),
						},
					}),
				).attr("role", "menuitem")
			: null,
		option(ui, t("All", "Alle"), !m.tag, Message.Tag({ tag: "" })),
		[...tags]
			.sort((a, b) => b[1] - a[1])
			.map(([tag]) =>
				option(ui, tag, m.tag === tag, Message.Tag({ tag })).key(tag),
			),
		h.div.class("menu-divider"),
		h.button
			.attr("type", "button")
			.attr("role", "menuitem")
			.prop("disabled", m.busy)
			.on(
				"click",
				Message.List({ list: { name: "", oldTag: "", selected: [] } }),
			)
			.children(t("New List", "Neue Liste"), icon(h, "plus-lg")),
	)
}

function filterMenu(ui: UI, kind: Kind) {
	const { h, m, t } = ui
	const detail = m.route.page === "person"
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
			.attr(
				"aria-label",
				detail ? t("Status filter", "Statusfilter") : t("Lists", "Listen"),
			)
			.children(
				detail && !active
					? h.svg
							.attrs({
								viewBox: "0 0 16 16",
								fill: "currentColor",
								"aria-hidden": "true",
							})
							.children(
								h.path.attr(
									"d",
									"M3 1h10v1H3zM1.5 3h13v1h-13zM2 5h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2m0 1a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1z",
								),
							)
					: icon(h, "sliders"),
			),
		h.div
			.class("menu list-filters")
			.attr("role", "menu")
			.children(
				h.div.children(
					h.div.class("menu-label").children("Status"),
					filters.map(filter =>
						option(
							ui,
							labels[filter],
							m.filter === filter,
							Message.Filter({ filter }),
						).key(filter),
					),
				),
				kind === "person"
					? h.div.children(
							h.div.class("menu-label").children(t("Sort", "Sortierung")),
							[false, true].map(alphabetical =>
								option(
									ui,
									alphabetical
										? t("Alphabetical", "Alphabetisch")
										: t("Recently updated", "Zuletzt aktualisiert"),
									m.alphabetical === alphabetical,
									Message.Sort(),
								).key(String(alphabetical)),
							),
						)
					: null,
				!detail ? listOptions(ui) : null,
			),
	)
}

function emptyResults({ h, m, t, edit }: UI, kind: Kind) {
	const detail = m.route.page === "person"
	const query = m.query
	const deleted =
		m.filter === "deleted" && (kind === "person" || !(query || m.tag))
	const search = !deleted && Boolean(query || m.tag)
	const done = !search && m.filter === "done"
	const add = !search && !deleted && kind === "person"
	function state(
		glyph: Parameters<typeof icon>[1],
		message: string,
		description: string,
	) {
		const tall = detail || kind === "person" || (!done && !deleted && !search)
		return h.div
			.class(
				`first list-empty ${deleted ? "deleted" : ""} ${tall ? "tall" : ""}`,
			)
			.children(
				h.div.children(icon(h, glyph)),
				h.h2.attr("role", "status").children(message),
				h.p.children(description),
				add
					? h.button
							.class("primary")
							.on("click", edit(blank("person", "", m.today)))
							.children(
								icon(h, "people-fill"),
								t("Add Person", "Person hinzufügen"),
							)
					: null,
			)
	}
	if (deleted)
		return state(
			"trash",
			{
				person: t("No Deleted People", "Keine gelöschten Personen"),
				note: t("No Deleted Notes", "Keine gelöschten Notizen"),
				reminder: t("No Deleted Reminders", "Keine gelöschten Erinnerungen"),
			}[kind],
			{
				person: t(
					"Deleted people will appear here.",
					"Gelöschte Personen werden hier angezeigt.",
				),
				note: t(
					"Deleted notes will appear here.",
					"Gelöschte Notizen werden hier angezeigt.",
				),
				reminder: t(
					"Deleted reminders will appear here.",
					"Gelöschte Erinnerungen werden hier angezeigt.",
				),
			}[kind],
		)
	if (search)
		return state(
			!detail ? "search" : kind === "note" ? "file-earmark-text" : "bell",
			{
				person: t(
					`No one found matching "${query}"`,
					`Keine passende Person zu "${query}" gefunden`,
				),
				note: t(
					`No notes found matching "${query}"`,
					`Keine passenden Notizen zu "${query}" gefunden`,
				),
				reminder: t(
					`No reminders found matching "${query}"`,
					`Keine passenden Erinnerungen zu "${query}" gefunden`,
				),
			}[kind],
			kind === "person"
				? t(
						"Try adjusting your search terms or add someone new",
						"Passe deine Suche an oder füge jemanden Neues hinzu",
					)
				: t("Try adjusting your search terms", "Passe deine Suchbegriffe an"),
		)
	if (done)
		return state(
			detail ? "check-lg" : "check-circle-fill",
			t("No Done Reminders", "Keine erledigten Erinnerungen"),
			t(
				"Completed reminders will appear here.",
				"Abgeschlossene Erinnerungen werden hier angezeigt.",
			),
		)
	if (add)
		return state(
			"people",
			t(
				"Each Person has their own space",
				"Jede Person hat ihren eigenen Bereich",
			),
			t(
				"Start adding the people who matter to you.",
				"Fang an, die Menschen hinzuzufügen, die dir wichtig sind.",
			),
		)
	return state(
		"bell",
		t("All caught up!", "Alles erledigt!"),
		t(
			"Tilly will help you remember what's important",
			"Tilly hilft dir, an Wichtiges zu denken",
		),
	)
}

export function list(ui: UI, kind: Kind) {
	const { h, m, t, title, edit, people } = ui
	const rows = visible(m, kind)
	const create = edit(blank(kind, m.route.id, m.today))
	const filtered = m.query || m.tag || m.filter !== "active"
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
	const owner = detail ? people.find(p => p.id === m.route.id) : undefined
	const empty = detail ? !filtered : !ui.data.entries.some(e => e.kind === kind)
	const add = {
		person: t("New Person", "Neue Person"),
		note: t("Add Note", "Notiz hinzufügen"),
		reminder: t("Add Reminder", "Erinnerung hinzufügen"),
	}[kind]
	return h.section.children(
		m.route.page === "person" ? null : h.h1.children(title[kind]),
		kind === "note" && !detail && empty
			? null
			: h.div
					.class(
						detail || kind === "person" ? "toolbar" : "toolbar journal-toolbar",
					)
					.children(
						detail ? personTabs(ui, rows.length) : null,
						h.div.class("search").children(
							icon(h, "search"),
							h.input
								.attr("type", "search")
								.attr("enterkeyhint", "search")
								.onMount(QuickSearch({}))
								.attr(
									"aria-label",
									detail ? t("Search...", "Suchen...") : placeholder[kind],
								)
								.attr(
									"placeholder",
									detail ? t("Search...", "Suchen...") : placeholder[kind],
								)
								.prop("value", m.query)
								.on("input", ({ value }) => Message.Search({ query: value })),
							m.query
								? h.button
										.class("clear-search")
										.attr("type", "button")
										.attr(
											"aria-label",
											kind !== "person"
												? t("Clear", "Löschen")
												: t("Clear Search", "Suche löschen"),
										)
										.on("click", Message.Search({ query: "" }))
										.children(icon(h, "x-lg"))
								: null,
							filterMenu(ui, kind),
						),
						h.button
							.class("primary new")
							.attr("aria-label", add)
							.attr("data-testid", testIds[kind].newButton)
							.on("click", create)
							.children(icon(h, "plus-lg"), h.span.children(add)),
					),
		rows.length
			? windowed(ui, rows)
			: kind !== "person" && empty
				? h.div.class("first journal").children(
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
							? h.button
									.class("primary")
									.on("click", create)
									.children(
										icon(
											h,
											kind === "note" ? "file-earmark-text" : "bell-fill",
										),
										kind === "note"
											? t(
													`Add note to ${owner.name}`,
													`Notiz für ${owner.name} hinzufügen`,
												)
											: t(
													`Add reminder for ${owner.name}`,
													`Erinnerung für ${owner.name} hinzufügen`,
												),
									)
							: null,
					)
				: emptyResults(ui, kind),
	)
}
