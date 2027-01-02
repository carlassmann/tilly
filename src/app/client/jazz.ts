import type { co, ResolveQuery } from "jazz-tools"
import { UserAccount } from "#shared/schema/user"
import { createPerson } from "#shared/tools/person-create"
import { updatePerson } from "#shared/tools/person-update"
import { createNote } from "#shared/tools/note-create"
import { updateNote } from "#shared/tools/note-update"
import { createReminder } from "#shared/tools/reminder-create"
import { updateReminder } from "#shared/tools/reminder-update"
import { blank, type Action, type Entry, type Snapshot } from "./model"
import { lines } from "./chat"
import { undoTarget } from "./tool-undo"
import {
	addTagToNewlySelectedPeople,
	normalizeHashtag,
	removeTagFromDeselectedPeople,
	renameTagForRemainingPeople,
} from "../features/people/lib/list-operations"
import { extractHashtags } from "../features/people/lib/list-utilities"
import { isPersonAdmin } from "#shared/lib/person-utils"

const list = { $each: { $onError: "catch" } } as const
const notes = {
	$each: { $onError: "catch", images: { $each: { $onError: "catch" } } },
} as const
const people = {
	$each: {
		$onError: "catch",
		avatar: { $onError: "catch" },
		notes,
		inactiveNotes: notes,
		reminders: list,
		inactiveReminders: list,
	},
} as const
export const resolve = {
	profile: true,
	root: {
		people,
		inactivePeople: people,
		notificationSettings: true,
		assistant: { stringifiedMessages: true },
	},
} as const satisfies ResolveQuery<typeof UserAccount>
export type Account = co.loaded<typeof UserAccount, typeof resolve>

// Slow or offline replicas can resolve the directory before nested journals.
export const directoryQuery = {
	root: { people: list },
} as const satisfies ResolveQuery<typeof UserAccount>
export function directory(
	me: co.loaded<typeof UserAccount, typeof directoryQuery>,
): Snapshot {
	const entries: Entry[] = []
	for (const p of me.root.people) {
		if (!p.$isLoaded || p.deletedAt) continue
		const id = p.$jazz.id
		entries.push({
			...blank("person", id, ""),
			id,
			name: p.name,
			content: p.summary ?? "",
			updated: p.updatedAt.getTime(),
			deleted: false,
			done: false,
			shared: !isPersonAdmin(p),
		})
	}
	return {
		loading: true,
		account: me.$jazz.id,
		entries,
		locale: me.root.language ?? "en",
		profile: "",
		signedIn: false,
		plus: false,
		chat: [],
		generating: false,
		chatError: "",
		time: "",
		timezone: "",
		devices: [],
	}
}

export function snapshot(
	me: Account,
	signedIn: boolean,
	plus = false,
): Snapshot {
	const { root } = me
	const settings = root.notificationSettings
	const entries: Entry[] = []
	const seen = new Set<string>()
	for (const p of [...root.people, ...(root.inactivePeople ?? [])]) {
		if (!p.$isLoaded || seen.has(p.$jazz.id)) continue
		const personId = p.$jazz.id
		const shared = !isPersonAdmin(p)
		seen.add(personId)
		entries.push({
			...blank("person", personId, ""),
			id: personId,
			shared,
			name: p.name,
			images: p.avatar?.$isLoaded ? [p.avatar.$jazz.id] : [],
			content: p.summary ?? "",
			deleted: !!p.deletedAt,
			deletedAt: p.deletedAt?.getTime(),
			done: false,
			updated: p.updatedAt.getTime(),
			created: p.createdAt.getTime(),
		})
		for (const n of [...p.notes, ...(p.inactiveNotes ?? [])]) {
			if (!n.$isLoaded || seen.has(n.$jazz.id)) continue
			seen.add(n.$jazz.id)
			entries.push({
				...blank(
					"note",
					personId,
					new Date(n.createdAt ?? n.$jazz.createdAt).toLocaleDateString(
						"sv-SE",
					),
				),
				id: n.$jazz.id,
				shared,
				name: n.title ?? "",
				images: n.images?.flatMap(i => (i.$isLoaded ? [i.$jazz.id] : [])) ?? [],
				content: n.content,
				pinned: !!n.pinned,
				deleted: !!n.deletedAt,
				deletedAt: n.deletedAt?.getTime(),
				created: n.createdAt?.getTime() ?? n.$jazz.createdAt,
				done: false,
				updated: n.updatedAt.getTime(),
			})
		}
		for (const r of [...p.reminders, ...(p.inactiveReminders ?? [])]) {
			if (!r.$isLoaded || seen.has(r.$jazz.id)) continue
			seen.add(r.$jazz.id)
			entries.push({
				...blank("reminder", personId, r.dueAtDate),
				id: r.$jazz.id,
				shared,
				content: r.text,
				unit: r.repeat?.unit ?? "",
				interval: String(r.repeat?.interval ?? 1),
				deleted: !!r.deletedAt,
				deletedAt: r.deletedAt?.getTime(),
				done: r.done,
				updated: r.updatedAt.getTime(),
			})
		}
	}
	const locale = root.language ?? "en"
	return {
		account: me.$jazz.id,
		profile: me.profile.name,
		locale,
		entries,
		signedIn,
		plus,
		chat: lines(root.assistant?.stringifiedMessages ?? [], locale),
		generating: !!root.assistant?.submittedAt,
		chatError: root.assistant?.errorMessage ?? "",
		time: settings?.notificationTime ?? "12:00",
		timezone:
			settings?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
		devices:
			settings?.pushDevices.map(d => ({
				name: d.deviceName,
				endpoint: d.endpoint,
				enabled: d.isEnabled,
			})) ?? [],
	}
}
export async function saveList(
	me: Account,
	{ oldTag, name, selected }: Extract<Action, { _tag: "SaveList" }>["list"],
) {
	const newTag = normalizeHashtag(name)
	if (newTag === "#" || (!oldTag && !selected.length))
		throw new Error("Enter a list name and select people.")
	const allPeople = me.root.people.flatMap(p =>
		p.$isLoaded && !p.deletedAt ? [p] : [],
	)
	const peopleInList = allPeople.filter(p =>
		extractHashtags(p.summary).includes(oldTag),
	)
	const selectedPeople = new Set(selected)
	const initialSelectedPeople = new Set(peopleInList.map(p => p.$jazz.id))
	const changes = {
		me,
		oldTag,
		newTag,
		selectedPeople,
		initialSelectedPeople,
		allPeople,
		peopleInList,
	}
	await removeTagFromDeselectedPeople(changes)
	if (oldTag && oldTag !== newTag) await renameTagForRemainingPeople(changes)
	await addTagToNewlySelectedPeople(changes)
}

export class StorageUnconfirmed extends Error {}

export async function write(
	me: Account,
	a: Extract<
		Action,
		{ _tag: "Save" | "Delete" | "Complete" | "Pin" | "UndoTool" }
	>,
	rescheduled?: (previous: string, next: string) => void,
) {
	return locallyStored(me, () => applyWrite(me, a, rescheduled))
}

export async function locallyStored<A>(me: Account, save: () => Promise<A>) {
	// A reload after navigation must see the write, even without a sync peer.
	let sync = me.$jazz.raw.core.node.syncManager
	let writes = sync.trackDirtyCoValues()
	let created
	try {
		created = await save()
	} catch (error) {
		writes.done()
		throw error
	}
	let timer
	try {
		await Promise.race([
			Promise.all(Array.from(writes.done(), id => sync.waitForStorageSync(id))),
			new Promise<never>((_, reject) => {
				timer = setTimeout(reject, 10000)
			}),
		])
	} catch {
		throw new StorageUnconfirmed(
			me.root.language === "de"
				? "Lokales Speichern nicht bestätigt. Lass die App geöffnet und prüfe den Speicherplatz."
				: "Could not confirm local storage. Keep the app open and check available space.",
		)
	} finally {
		clearTimeout(timer)
	}
	return created
}

async function applyWrite(
	me: Account,
	a: Extract<
		Action,
		{ _tag: "Save" | "Delete" | "Complete" | "Pin" | "UndoTool" }
	>,
	rescheduled?: (previous: string, next: string) => void,
): Promise<string | undefined> {
	switch (a._tag) {
		case "UndoTool": {
			const { change } = a
			const entry = undoTarget(snapshot(me, true).entries, change)
			if (!entry)
				throw new Error(
					me.root.language === "de"
						? "Der Eintrag wurde inzwischen geändert."
						: "This record has changed.",
				)
			const { id, personId, kind } = entry
			if (change.operation !== "update")
				return applyWrite(me, {
					_tag: "Delete",
					kind,
					id,
					personId,
					deleted: change.operation === "create",
				})
			if (!change.previous) throw new Error("Missing previous record")
			switch (change.kind) {
				case "person": {
					const { name, summary } = change.previous
					await updatePerson(me, { personId, name, summary: summary ?? "" })
					return
				}
				case "note": {
					const { content, pinned, title, createdAt } = change.previous
					await updateNote(me, {
						personId,
						noteId: id,
						content,
						pinned,
						title: title ?? "",
						createdAt,
					})
					return
				}
				case "reminder": {
					const { text, dueAtDate, repeat, done } = change.previous
					await updateReminder(me, {
						personId,
						reminderId: id,
						text,
						dueAtDate,
						repeat,
						done,
					})
					return
				}
				default:
					return change satisfies never
			}
		}
		case "Complete": {
			const { current, previous } = await updateReminder(me, {
				personId: a.personId,
				reminderId: a.id,
				...(a.undo
					? { dueAtDate: a.undo.previous, expectedDueAtDate: a.undo.next }
					: { done: a.done }),
			})
			if (
				a.done &&
				!a.undo &&
				previous.repeat &&
				previous.dueAtDate !== current.dueAtDate
			)
				rescheduled?.(previous.dueAtDate, current.dueAtDate)
			return
		}
		case "Pin":
			await updateNote(me, {
				personId: a.personId,
				noteId: a.id,
				pinned: a.pinned,
			})
			return
		case "Delete": {
			const change = {
				personId: a.personId,
				deletedAt: a.deleted ? new Date() : undefined,
			}
			switch (a.kind) {
				case "person":
					if (
						![...me.root.people, ...(me.root.inactivePeople ?? [])].some(
							p => p.$isLoaded && p.$jazz.id === a.personId && isPersonAdmin(p),
						)
					)
						throw new Error("Only the owner can delete or restore this person.")
					await updatePerson(me, change)
					return
				case "note":
					await updateNote(me, { ...change, noteId: a.id })
					return
				case "reminder":
					await updateReminder(me, { ...change, reminderId: a.id })
					return
				default:
					return a.kind satisfies never
			}
		}
		case "Save": {
			let files = [...a.draft.attachments]
			const { id, personId, kind, content, pinned, date, unit, interval } =
				a.draft
			if (kind === "person") {
				const avatarFile =
					files[0] ?? (a.draft.removed.length ? null : undefined)
				const name = a.draft.name.trim()
				if (!name) throw new Error("Enter a name.")
				if (!id)
					return (
						await createPerson(me, { name, summary: content, avatarFile })
					).current.personId
				await updatePerson(me, {
					personId: id,
					name,
					summary: content,
					avatarFile,
				})
				return
			}
			if (
				!personId ||
				(!content.trim() &&
					(kind !== "note" || (!files.length && !a.draft.images.length)))
			)
				throw new Error("Choose a person and enter text.")
			if (kind === "note") {
				const createdAt = new Date()
				if (date) {
					const [year, month, day] = date.split("-").map(Number)
					createdAt.setFullYear(year, month - 1, day)
					if (createdAt.toLocaleDateString("sv-SE") !== date)
						throw new Error("Invalid date")
				}
				const original = me.root.people.find(
					p => p.$isLoaded && p.$jazz.id === personId,
				)
				const note =
					id && original?.$isLoaded
						? original.notes.find(n => n.$isLoaded && n.$jazz.id === id)
						: undefined
				const changed =
					date &&
					note?.$isLoaded &&
					new Date(note.createdAt ?? note.$jazz.createdAt).toLocaleDateString(
						"sv-SE",
					) !== date
				const imageFiles = files.length ? files : undefined
				const removedImageIds = a.draft.removed.length
					? [...a.draft.removed]
					: undefined
				if (id)
					await updateNote(me, {
						personId,
						noteId: id,
						createdAt: changed ? createdAt.toISOString() : undefined,
						content,
						pinned,
						imageFiles,
						removedImageIds,
					})
				else
					await createNote(me, {
						personId,
						createdAt,
						content,
						pinned,
						title: "",
						imageFiles,
					})
				return
			}
			if (
				!date ||
				(unit &&
					(!Number.isSafeInteger(Number(interval)) || Number(interval) < 1))
			)
				throw new Error("Check the date and repeat interval.")
			const fields = {
				personId,
				text: content,
				dueAtDate: date,
				repeat: unit ? { unit, interval: Number(interval) } : undefined,
			}
			if (id) await updateReminder(me, { ...fields, reminderId: id })
			else await createReminder(me, fields)
		}
	}
}
