import { expect, test } from "bun:test"
import { Effect, Stream } from "effect"
import { listPreferences } from "./list-preferences"
import {
	blank,
	initial,
	Message,
	route,
	update,
	visible,
	type Entry,
	type Kind,
	type Model,
} from "./model"

function path(page: string) {
	return route(new URL(`https://tilly.social/app/${page}`))
}

function entry(kind: Kind, id: string, fields: Partial<Entry> = {}): Entry {
	return {
		...blank(kind, kind === "person" ? id : "ada", ""),
		id,
		shared: false,
		updated: 1,
		deleted: false,
		done: false,
		...fields,
	}
}

const ada = entry("person", "ada", { name: "Ada", content: "#Friends, #work" })

function start(page: string, entries: Entry[] = [ada]): Model {
	return update(
		initial(path(page), "2027-01-02", true),
		Message.Changed({
			data: {
				account: "one",
				profile: "",
				locale: "en",
				entries,
				signedIn: true,
				plus: false,
				chat: [],
				generating: false,
				chatError: "",
				time: "",
				timezone: "",
				devices: [],
			},
		}),
	)
}

function go(m: Model, page: string) {
	return update(m, Message.Navigated({ route: path(page) }))
}

function toolbar({ query, filter, tag, alphabetical }: Model) {
	return { query, filter, tag, alphabetical }
}

test("global lists remember searches and preferences separately across navigation", () => {
	let m = update(start("people"), Message.Search({ query: "Ada" }))
	m = update(m, Message.Sort())
	m = update(m, Message.Tag({ tag: "#work" }))
	m = update(go(m, "reminders"), Message.Filter({ filter: "done" }))
	m = update(m, Message.Search({ query: "call" }))
	const notes = go(m, "notes")
	const back = go(go(notes, "people/ada"), "people")
	expect([notes, back, go(back, "reminders")].map(toolbar))
		.toMatchInlineSnapshot(`
	  [
	    {
	      "alphabetical": false,
	      "filter": "active",
	      "query": "",
	      "tag": "",
	    },
	    {
	      "alphabetical": true,
	      "filter": "active",
	      "query": "Ada",
	      "tag": "#work",
	    },
	    {
	      "alphabetical": false,
	      "filter": "done",
	      "query": "call",
	      "tag": "",
	    },
	  ]
	`)
})

test("person tabs share the search but keep separate status filters", () => {
	let m = update(start("people/ada"), Message.Search({ query: "trip" }))
	m = update(m, Message.Filter({ filter: "deleted" }))
	const reminders = go(m, "people/ada?tab=reminders")
	const notes = go(
		update(reminders, Message.Filter({ filter: "done" })),
		"people/ada",
	)
	expect(
		[
			reminders,
			notes,
			go(notes, "people/ada?tab=reminders"),
			go(notes, "people/ben"),
		].map(({ query, filter }) => [query, filter]),
	).toMatchInlineSnapshot(`
		  [
		    [
		      "trip",
		      "active",
		    ],
		    [
		      "trip",
		      "deleted",
		    ],
		    [
		      "trip",
		      "done",
		    ],
		    [
		      "",
		      "active",
		    ],
		  ]
		`)
})

test("the subscription restores account preferences but never stores searches", async () => {
	const items = new Map<string, string>()
	async function sync(m: Model) {
		const sub = listPreferences(m, () => ({
			getItem: key => items.get(key) ?? null,
			setItem: (key, value) => items.set(key, value),
		}))
		if (!sub) return m
		const messages = await Effect.runPromise(Stream.runCollect(sub.stream))
		for (const message of messages) m = update(m, message)
		return m
	}
	const first = await sync(start("people"))
	let m = update(first, Message.Search({ query: "private" }))
	m = update(m, Message.Tag({ tag: "#friends" }))
	m = update(m, Message.Sort())
	m = update(go(m, "reminders"), Message.Filter({ filter: "done" }))
	await sync(m)
	const restored = await sync(start("people"))
	const other = await sync(
		update(
			restored,
			Message.Changed({
				data: { ...restored.data!, account: "two" },
			}),
		),
	)
	expect([restored, go(restored, "reminders"), other].map(toolbar))
		.toMatchInlineSnapshot(`
	  [
	    {
	      "alphabetical": true,
	      "filter": "active",
	      "query": "",
	      "tag": "#friends",
	    },
	    {
	      "alphabetical": false,
	      "filter": "done",
	      "query": "",
	      "tag": "",
	    },
	    {
	      "alphabetical": false,
	      "filter": "active",
	      "query": "",
	      "tag": "",
	    },
	  ]
	`)
})

test("tag punctuation and case match discovery, including deleted people", () => {
	const m = update(
		start("people", [
			ada,
			entry("person", "ben", { deleted: true, content: "#friends." }),
			entry("person", "eve", { content: "#friends2" }),
			entry("note", "journal"),
			entry("reminder", "call"),
		]),
		Message.Tag({ tag: "#friends" }),
	)
	expect(
		[
			visible(m, "person"),
			visible(m, "note"),
			visible(m, "reminder"),
			visible({ ...m, filter: "deleted" }, "person"),
		].map(rows => rows.map(e => e.id)),
	).toMatchInlineSnapshot(`
	  [
	    [
	      "ada",
	    ],
	    [
	      "journal",
	    ],
	    [
	      "call",
	    ],
	    [
	      "ben",
	    ],
	  ]
	`)
})

test("owner names match global searches, journal searches match only content", () => {
	const m = update(
		start("notes", [
			ada,
			entry("note", "book", { name: "Ada" }),
			entry("reminder", "call"),
			entry("note", "trip", { content: "Trip with Ada" }),
		]),
		Message.Search({ query: "ada" }),
	)
	const detail = update(go(m, "people/ada"), Message.Search({ query: "ada" }))
	expect(
		[m, detail].map(state =>
			[...visible(state, "note"), ...visible(state, "reminder")].map(e => e.id),
		),
	).toMatchInlineSnapshot(`
	  [
	    [
	      "book",
	      "trip",
	      "call",
	    ],
	    [
	      "trip",
	    ],
	  ]
	`)
})

test("creation and deletion chronology survive pinning and later edits", () => {
	const kinds = ["person", "note", "reminder"] as const
	const m = start("notes", [
		ada,
		entry("note", "old", { pinned: true, created: 1, updated: 3 }),
		entry("note", "new", { created: 2 }),
		...kinds.flatMap(kind => [
			entry(kind, "earlier", {
				deleted: true,
				deletedAt: 1,
				updated: 3,
				pinned: true,
			}),
			entry(kind, "later", { deleted: true, deletedAt: 2 }),
		]),
	])
	expect(
		[
			visible(m, "note"),
			visible(go(m, "people/ada"), "note"),
			...kinds.map(kind => visible({ ...m, filter: "deleted" }, kind)),
		].map(rows => rows.map(e => e.id)),
	).toMatchInlineSnapshot(`
	  [
	    [
	      "new",
	      "old",
	    ],
	    [
	      "new",
	      "old",
	    ],
	    [
	      "later",
	      "earlier",
	    ],
	    [
	      "later",
	      "earlier",
	    ],
	    [
	      "later",
	      "earlier",
	    ],
	  ]
	`)
})
