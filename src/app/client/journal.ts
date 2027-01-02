import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { Action, Message, type Entry } from "./model"
import { journalImages } from "./journal-images"
import {
	icon,
	markdown,
	photo,
	relativeTime,
	remove,
	restore,
	type UI,
} from "./view"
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
					.children(icon(h, "trash"), t(`Deleted ${ago}`, `Gelöscht ${ago}`))
			: h.span
					.class("completed")
					.children(icon(h, "check-lg"), t(`Done ${ago}`, `Erledigt ${ago}`))
	}
	if (e.kind === "note") return relativeTime(ui, e.created ?? e.updated)
	const date = Date.parse(e.date)
	return h.span.class(e.date <= m.today ? "due" : "").children(
		e.unit ? "↻ " : icon(h, "bell"),
		Number.isNaN(date) ? e.date : dates[data.locale].format(date),
		e.unit ? " · " : null,
		e.unit
			? new Intl.NumberFormat(data.locale, {
					style: "unit",
					unit: e.unit,
					unitDisplay: "long",
				}).format(Number(e.interval))
			: null,
	)
}

function actions(ui: UI, e: Entry, person: Entry | undefined) {
	const { h, button, run, edit, go, t } = ui
	const { id, personId, kind } = e
	const collapse = t("Show less", "Weniger anzeigen")
	return h.div.class("actions").children(
		h.button
			.attr("aria-label", collapse)
			.attr("title", collapse)
			.on("click", Message.Expand({ id }))
			.children(icon(h, "chevron-up")),
		e.deleted
			? restore(ui, e)
			: [
					kind === "reminder"
						? button(
								e.done ? t("Reopen", "Öffnen") : t("Done", "Erledigt"),
								run(Action.Complete({ id, personId, done: !e.done })),
								testIds.reminder.doneToggle,
							)
						: null,
					button(t("Edit", "Bearbeiten"), edit(e), testIds[kind].editButton),
					kind === "note"
						? button(
								e.pinned ? t("Unpin", "Lösen") : t("Pin", "Anheften"),
								run(Action.Pin({ id, personId, pinned: !e.pinned })),
								testIds.note.pinButton,
							)
						: null,
					person
						? h.button
								.attr("aria-label", person.name)
								.attr("title", person.name)
								.on("click", go(`people/${personId}?tab=${kind}s`))
								.children(icon(h, "person-fill"))
						: null,
					remove(ui, e),
				],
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
							e.shared
								? h.span
										.attr("title", t("Shared", "Geteilt"))
										.children(icon(h, "people"))
								: null,
						),
						note
							? h.div
									.class(overflow ? "journal-preview" : "")
									.attr("id", `journal-${e.id}`)
									.attr("data-testid", testIds.note.content)
									.children(
										h.div.children(
											e.pinned
												? h.span
														.class("journal-pin")
														.attr("title", t("Pinned", "Angeheftet"))
														.children("★ ")
												: null,
											markdown(h, e.content, !open),
										),
									)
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
