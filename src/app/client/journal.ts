import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { Action, Message, type Entry } from "./model"
import { journalImages } from "./journal-images"
import { icon, markdown, photo, relativeTime, type UI } from "./view"
import "./journal.css"

// Highlight rendered text without altering the nodes owned by the Markdown view.
const SearchMatches = Mount.make(
	"Journal search matches",
	{ args: { query: Schema.String } },
	(node: HTMLElement, { query }) =>
		Effect.callback<never>(() => {
			if (!("highlights" in CSS)) return
			const matches = CSS.highlights.get("journal-match") ?? new Highlight()
			CSS.highlights.set("journal-match", matches)
			const ranges: Range[] = []
			const pattern = new RegExp(
				query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
				"giu",
			)
			function refresh() {
				for (const range of ranges) matches.delete(range)
				ranges.length = 0
				for (const root of node.querySelectorAll(
					".journal-name,[data-testid]",
				)) {
					const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
					while (walker.nextNode()) {
						const text = walker.currentNode
						for (const match of (text.nodeValue ?? "").matchAll(pattern)) {
							const range = document.createRange()
							range.setStart(text, match.index)
							range.setEnd(text, match.index + match[0].length)
							matches.add(range)
							ranges.push(range)
						}
					}
				}
			}
			refresh()
			const observer = new MutationObserver(refresh)
			observer.observe(node, {
				subtree: true,
				childList: true,
				characterData: true,
			})
			return Effect.sync(() => {
				observer.disconnect()
				for (const range of ranges) matches.delete(range)
				if (!matches.size) CSS.highlights.delete("journal-match")
			})
		}),
)

// Measure the unclipped content so both directions animate from the actual height.
const NoteHeight = Mount.make("Note height", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const observer = new ResizeObserver(([entry]) => {
			node.style.setProperty(
				"--note-height",
				`${Math.ceil(entry.contentRect.height)}px`,
			)
		})
		observer.observe(node.firstElementChild!)
		return Effect.sync(() => observer.disconnect())
	}),
)

// Keep Markdown selectable and its links independent of the disclosure button.
const JournalEntry = Mount.make("Journal entry", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		function click(event: MouseEvent) {
			if (event.target instanceof Element && event.target.closest("a,button"))
				return
			if (window.getSelection()?.toString().trim()) return
			node.querySelector<HTMLButtonElement>("[aria-expanded]")?.click()
		}
		node.addEventListener("click", click)
		return Effect.sync(() => node.removeEventListener("click", click))
	}),
)

const dates = {
	en: new Intl.DateTimeFormat("en", { timeZone: "UTC" }),
	de: new Intl.DateTimeFormat("de", { timeZone: "UTC" }),
}

function status(ui: UI, e: Entry) {
	const { h, t, m, data } = ui
	if (e.deleted || e.done) {
		const ago = relativeTime(ui, e.deletedAt ?? e.updated)
		return e.deleted
			? h.span
					.class("danger")
					.children(
						icon(h, "trash"),
						e.kind === "note" ? ago : t(`Deleted ${ago}`, `${ago} gelöscht`),
					)
			: h.span
					.class("completed")
					.children(icon(h, "check-lg"), t(`Done ${ago}`, `${ago} erledigt`))
	}
	if (e.kind === "note") return relativeTime(ui, e.created ?? e.updated)
	const date = Date.parse(e.date)
	return h.span.class(e.date <= m.today ? "due" : "").children(
		e.unit
			? icon(h, "arrow-repeat")
			: h.svg
					.attrs({
						viewBox: "0 0 16 16",
						fill: "none",
						stroke: "currentColor",
						"aria-hidden": "true",
					})
					.children(
						h.path.attr(
							"d",
							"M3 1.5h10q2.5 0 2.5 2.5v9q0 2.5-2.5 2.5H3Q.5 15.5.5 13V4Q.5 1.5 3 1.5ZM.5 5.5h15M4 0v3M12 0v3",
						),
					),
		Number.isNaN(date) ? e.date : dates[data.locale].format(date),
	)
}

function actions(ui: UI, e: Entry, person: Entry | undefined) {
	const { h, run, edit, go, t, m } = ui
	const { id, personId, kind } = e
	const control = (
		name: Parameters<typeof icon>[1],
		label: string,
		msg: Message,
		testId?: string,
	) =>
		h.button
			.attr("aria-label", label)
			.attr("data-testid", testId)
			.prop("disabled", m.busy)
			.on("click", msg)
			.children(icon(h, name), h.span.children(label))
	const ref = { id, personId, kind }
	return h.div
		.class("actions")
		.children(
			h.div.children(
				control(
					"chevron-up",
					t("Show less", "Weniger anzeigen"),
					Message.Expand({ id }),
				),
				e.deleted
					? control(
							"arrow-counterclockwise",
							t("Restore", "Wiederherstellen"),
							run(Action.Delete({ ...ref, deleted: false })),
							testIds[kind].restoreButton,
						)
					: kind === "reminder"
						? control(
								e.done ? "arrow-counterclockwise" : "check-lg",
								e.done
									? t("Mark as Undone", "Als nicht erledigt markieren")
									: t("Mark as Done", "Als erledigt markieren"),
								run(Action.Complete({ id, personId, done: !e.done })),
								testIds.reminder.doneToggle,
							)
						: null,
				e.deleted || e.done
					? null
					: control(
							"pencil-square",
							t("Edit", "Bearbeiten"),
							edit(e),
							testIds[kind].editButton,
						),
				kind === "note" && !e.deleted
					? control(
							"pin",
							e.pinned ? t("Unpin", "Lösen") : t("Pin", "Anheften"),
							run(Action.Pin({ id, personId, pinned: !e.pinned })),
							testIds.note.pinButton,
						)
					: null,
				person
					? control(
							"person-fill",
							t("View Person", "Person ansehen"),
							go(`people/${personId}`),
						)
					: null,
			),
			e.deleted && e.shared
				? null
				: control(
						"trash",
						e.deleted
							? t("Permanently Delete", "Endgültig löschen")
							: t("Delete", "Löschen"),
						e.deleted
							? Message.Confirm({ action: Action.Purge(ref) })
							: run(Action.Delete({ ...ref, deleted: true })),
						e.deleted ? undefined : testIds[kind].deleteButton,
					).class("danger"),
		)
}

const indexes = new WeakMap<
	UI,
	{ people: Map<string, Entry>; due: Set<string> }
>()
function index(ui: UI) {
	const cached = indexes.get(ui)
	if (cached) return cached
	const people = new Map(ui.people.map(p => [p.id, p]))
	const due = new Set<string>()
	for (const r of ui.data.entries) {
		if (r.kind === "reminder" && !r.deleted && !r.done && r.date <= ui.m.today)
			due.add(r.personId)
	}
	const result = { people, due }
	indexes.set(ui, result)
	return result
}

export function journalRow(ui: UI, e: Entry) {
	const { h, m, t, go } = ui
	const open = m.expanded === e.id
	const note = e.kind === "note"
	const person =
		m.route.page === "person" ? undefined : index(ui).people.get(e.personId)
	const detail = go(`people/${e.personId}`)
	const personLink = () =>
		h.a
			.attr("href", `/app/people/${e.personId}`)
			.attr("draggable", "false")
			.on(
				"click",
				({ ctrl, meta, shift, alt, button }) =>
					ctrl || meta || shift || alt || button !== 0 ? undefined : detail,
				{ preventDefault: true },
			)
	const overflow =
		note && (e.content.length > 280 || e.content.split("\n", 5).length > 4)
	const due = person && note && !e.deleted && index(ui).due.has(e.personId)
	const query = m.query.trim()
	const body = query ? h.div.onMount(SearchMatches({ query })) : h.div
	return h.div
		.class(person ? "journal-row with-avatar" : "journal-row")
		.children(
			h.div
				.class("entry")
				.onMount(JournalEntry({}))
				.children(
					person
						? personLink()
								.attr("aria-label", person.name)
								.children(
									person.images.length
										? photo(h, person.images[0], 96)
										: h.span.class("initial").children(person.name.slice(0, 1)),
								)
						: null,
					body.class("journal-body").children(
						h.div.class("journal-meta").children(
							h.button
								.class(note && !e.deleted ? "note-time" : "")
								.attr("aria-expanded", open ? "true" : "false")
								.attr("aria-describedby", `journal-${e.id}`)
								.on("click", Message.Expand({ id: e.id }))
								.children(status(ui, e)),
							person
								? personLink().class("journal-name").children(person.name)
								: null,
							due
								? h.span
										.class("journal-due")
										.attr("title", t("Reminder due", "Erinnerung fällig"))
								: null,
							note && !e.deleted && e.shared
								? h.span
										.attr("title", t("Shared", "Geteilt"))
										.children(icon(h, "people"))
								: null,
							note && !e.deleted && e.pinned
								? h.span
										.class("journal-pin")
										.attr("role", "img")
										.attr("aria-label", t("Pinned", "Angeheftet"))
										.children(icon(h, "pin-fill"))
								: null,
						),
						note
							? (overflow
									? h.div.class("journal-preview").onMount(NoteHeight({}))
									: h.div
								)
									.attr("id", `journal-${e.id}`)
									.attr("data-testid", testIds.note.content)
									.children(h.div.children(markdown(h, e.content)))
							: h.p
									.attr("id", `journal-${e.id}`)
									.attr("data-testid", testIds.reminder.text)
									.children(e.content),
					),
				),
			h.div
				.class("journal-panel")
				.attr("inert", open ? undefined : "")
				.children(h.div.children(actions(ui, e, person))),
			journalImages(ui, e),
		)
}
