import { expect, test } from "bun:test"
import { createAccount, seedPerson } from "#shared/tools/test-helpers"
import { setActiveAccount } from "jazz-tools/testing"
import {
	acceptPersonInvite,
	createPersonInviteLink,
} from "../features/people/lib/person-sharing"
import { parseInviteHash } from "../features/people/lib/invite"
import { resolve, snapshot, write } from "./jazz"
import {
	Action,
	Message,
	initial,
	route,
	update,
	visible,
	blank,
} from "./model"
import { backup, restoreBackup } from "./backup"
import { createNote } from "#shared/tools/note-create"
import { updateNote } from "#shared/tools/note-update"
import { toolUndo } from "./tool-undo"

test("a saved assistant edit can undo the matching Jazz revision", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const personId = (await seedPerson(owner, { name: "Jo" })).$jazz.id
	const { current } = await createNote(owner, {
		personId,
		content: "One",
		title: "",
		pinned: false,
	})
	const edit = await updateNote(owner, {
		personId,
		noteId: current.noteId,
		content: "Two",
		pinned: true,
	})
	const account = await owner.$jazz.ensureLoaded({ resolve })
	const read = () =>
		snapshot(account, true).entries.find(e => e.id === current.noteId)!
	const change = toolUndo("tool-editNote", edit)!
	const before = read()
	await write(account, Action.UndoTool({ change }))
	const after = read()
	expect([before.content, before.pinned, after.content, after.pinned])
		.toMatchInlineSnapshot(`
		[
		  "Two",
		  true,
		  "One",
		  false,
		]
	`)
	await expect(write(account, Action.UndoTool({ change }))).rejects.toThrow(
		"changed",
	)
})

test("backdated notes keep their date and reminder undo rejects a later reschedule", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const personId = (await seedPerson(owner, { name: "Ada" })).$jazz.id
	const load = () => owner.$jazz.ensureLoaded({ resolve })
	const read = async () => snapshot(await load(), false).entries
	await write(
		await load(),
		Action.Save({
			draft: { ...blank("note", personId, "2025-03-05"), content: "Lunch" },
		}),
	)
	const note = (await read()).find(e => e.kind === "note")!
	await write(
		await load(),
		Action.Save({ draft: { ...note, date: "2025-02-04" } }),
	)
	const edited = (await read()).find(e => e.id === note.id)!
	await write(
		await load(),
		Action.Save({
			draft: {
				...blank("reminder", personId, "2026-03-01"),
				content: "Call",
				unit: "day",
			},
		}),
	)
	const id = (await read()).find(e => e.kind === "reminder")!.id
	const done = Action.Complete({ personId, id, done: true })
	let undo = { previous: "", next: "" }
	await write(await load(), done, (previous, next) => {
		undo = { previous, next }
	})
	const revert = Action.Complete({ personId, id, done: false, undo })
	await write(await load(), revert)
	const restored = (await read()).find(e => e.id === id)!
	await write(await load(), done)
	await write(await load(), done)
	await expect(write(await load(), revert)).rejects.toThrow("changed")
	expect([note.date, edited.date, restored.date, undo.next])
		.toMatchInlineSnapshot(`
		[
		  "2025-03-05",
		  "2025-02-04",
		  "2026-03-01",
		  "2026-03-02",
		]
	`)
})

test("a late save failure stays visible while typing in another draft", () => {
	const path = route(new URL("https://tilly.social/app/people"))
	const draft = blank("person", "", "")
	const saving = update(
		initial(path, "2027-01-02", true),
		Message.Run({ action: Action.Save({ draft }) }),
	)
	const next = update(
		update(saving, Message.Navigated({ route: path })),
		Message.Edit({ draft }),
	)
	const failed = update(
		next,
		Message.Completed({
			runId: saving.runId,
			result: Message.Failed({ error: "Photo unreadable" }),
		}),
	)
	const typed = update(
		failed,
		Message.Edit({ draft: { ...draft, name: "Emma" } }),
	)
	expect([typed.error, typed.draft?.name]).toMatchInlineSnapshot(`
		[
		  "Photo unreadable",
		  "Emma",
		]
	`)
})

test("a collaborator cannot move the owner's contact to trash", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const collaborator = await createAccount()
	const person = await seedPerson(owner, { name: "Ada" })
	const loaded = await person.$jazz.ensureLoaded({
		resolve: {
			notes: { $each: { $onError: "catch" } },
			reminders: { $each: { $onError: "catch" } },
			inactiveNotes: { $each: { $onError: "catch" } },
			inactiveReminders: { $each: { $onError: "catch" } },
		},
	})
	const link = await createPersonInviteLink(
		loaded,
		owner.$jazz.id,
		"https://tilly.social/app/invite",
	)
	const invite = parseInviteHash(new URL(link).hash)!
	await owner.$jazz.waitForAllCoValuesSync()
	setActiveAccount(collaborator)
	const me = await collaborator.$jazz.ensureLoaded({
		resolve: { root: { people: true } },
	})
	await acceptPersonInvite(me, invite)
	const account = await collaborator.$jazz.ensureLoaded({ resolve })
	const [entry] = snapshot(account, true).entries
	await expect(
		write(
			account,
			Action.Delete({
				kind: "person",
				id: entry.id,
				personId: entry.id,
				deleted: true,
			}),
		),
	).rejects.toThrow("Only the owner")
	expect({ shared: entry.shared, deletedAt: person.deletedAt })
		.toMatchInlineSnapshot(`
		{
		  "deletedAt": undefined,
		  "shared": true,
		}
	`)
})

test("the assistant and UI see the same Jazz records across edits, trash and restore", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const load = () => owner.$jazz.ensureLoaded({ resolve })
	const state = initial(
		route(new URL("https://tilly.social/app/notes")),
		"2027-01-02",
		false,
	)
	const personId = (await write(
		await load(),
		Action.Save({
			draft: { ...blank("person", "", ""), name: "Ada", content: "#friends" },
		}),
	))!
	await write(
		await load(),
		Action.Save({ draft: { ...blank("note", personId, ""), content: "Book" } }),
	)
	await write(
		await load(),
		Action.Save({
			draft: { ...blank("reminder", personId, state.today), content: "Call" },
		}),
	)
	const read = async () =>
		update(state, Message.Changed({ data: snapshot(await load(), false) }))
	const before = await read()
	const [note] = visible(before, "note")
	const [reminder] = visible(before, "reminder")
	await write(
		await load(),
		Action.Complete({ personId, id: reminder.id, done: true }),
	)
	await write(await load(), Action.Pin({ personId, id: note.id, pinned: true }))
	const trash = { personId, kind: "person" as const, id: personId }
	await write(await load(), Action.Delete({ ...trash, deleted: true }))
	const deleted = await read()
	await write(await load(), Action.Delete({ ...trash, deleted: false }))
	const after = await read()
	expect({
		active: visible(before, "note").map(n => n.content),
		hidden: visible(deleted, "note").map(n => n.content),
		deleted: visible({ ...deleted, filter: "deleted" }, "person").map(
			p => p.name,
		),
		restored: visible({ ...after, tag: "#friends" }, "note").map(n => ({
			text: n.content,
			pinned: n.pinned,
		})),
		done: visible({ ...after, filter: "done" }, "reminder").map(r => r.content),
	}).toMatchInlineSnapshot(`
   {
     "active": [
       "Book",
     ],
     "deleted": [
       "Ada",
     ],
     "done": [
       "Call",
     ],
     "hidden": [],
     "restored": [
       {
         "pinned": true,
         "text": "Book",
       },
     ],
   }
 `)
})

test("an additive backup import preserves existing contacts and validates before writing", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const load = () => owner.$jazz.ensureLoaded({ resolve })
	await write(
		await load(),
		Action.Save({ draft: { ...blank("person", "", ""), name: "Existing" } }),
	)
	const data = {
		type: "tilly",
		version: 1,
		people: [
			{
				name: "Sam",
				notes: [{ content: "Met in May" }],
				reminders: [{ text: "Lunch", dueAtDate: "2027-01-12" }],
			},
		],
	}
	await restoreBackup(await load(), data)
	await expect(
		restoreBackup(await load(), {
			...data,
			people: [{ name: "Bad", notes: [{}] }],
		}),
	).rejects.toThrow()
	expect(
		(await backup(await load())).people.map(p => [
			p.name,
			p.notes?.map(n => n.content),
			p.reminders?.map(r => r.text),
		]),
	).toMatchInlineSnapshot(`
   [
     [
       "Existing",
       [],
       [],
     ],
     [
       "Sam",
       [
         "Met in May",
       ],
       [
         "Lunch",
       ],
     ],
   ]
 `)
})

test("a remote update preserves a draft, account switches and history navigation clear it", async () => {
	const owner = await createAccount({ isCurrentActive: true })
	const data = snapshot(await owner.$jazz.ensureLoaded({ resolve }), false)
	const path = route(
		new URL("https://tilly.social/app/people/co_123?tab=reminders"),
	)
	const model = {
		...initial(path, "2027-01-02", true),
		data,
		draft: { ...blank("reminder", path.id, ""), content: "Dinner" },
	}
	expect({
		path,
		sync: update(model, Message.Changed({ data })).draft?.content,
		switch: update(
			model,
			Message.Changed({ data: { ...data, account: "another" } }),
		).draft,
		back: update(
			model,
			Message.Navigated({
				route: route(new URL("https://tilly.social/app/people")),
			}),
		).draft,
	}).toMatchInlineSnapshot(`
   {
     "back": null,
     "path": {
       "id": "co_123",
       "page": "person",
       "tab": "reminder",
     },
     "switch": null,
     "sync": "Dinner",
   }
 `)
})
