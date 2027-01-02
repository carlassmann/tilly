import { Schema } from "effect"
import { co, Group } from "jazz-tools"
import { createImage, loadImage } from "jazz-tools/media"
import { Note, Person, Reminder } from "#shared/schema/user"
import {
	permanentlyDeleteAllPeople,
	permanentlyDeleteNote,
	permanentlyDeletePerson,
	permanentlyDeleteReminder,
} from "#shared/lib/delete-covalue"
import { removeCoListRefsById } from "#shared/lib/co-list-utils"
import { isPersonAdmin } from "#shared/lib/person-utils"
import {
	FileDataSchema,
	type FileData,
	type FilePerson,
} from "../features/settings/lib/data-file-schema"
import { dataURLToFile } from "../features/settings/lib/data-utils"
import type { Account } from "./jazz"
import type { Action } from "./model"

async function imageData(id: string) {
	const blob = (await loadImage(id))?.image.toBlob()
	if (!blob) throw new Error("Wait for photos to sync before exporting.")
	return {
		dataURL: await new Promise<string>((resolve, reject) => {
			const reader = new FileReader()
			reader.onerror = () => reject(reader.error)
			reader.onload = () => resolve(String(reader.result))
			reader.readAsDataURL(blob)
		}),
	}
}
export async function backup(me: Account): Promise<FileData> {
	const people: FilePerson[] = []
	for (const p of [...me.root.people, ...(me.root.inactivePeople ?? [])]) {
		if (!p.$isLoaded) throw new Error("A person could not be loaded.")
		const notes: Array<NonNullable<FilePerson["notes"]>[number]> = []
		for (const n of [...p.notes, ...(p.inactiveNotes ?? [])]) {
			if (!n.$isLoaded) throw new Error("A note could not be loaded.")
			const images = await Promise.all(
				(n.images ?? []).map(i => imageData(i.$jazz.id)),
			)
			notes.push({
				id: n.$jazz.id,
				content: n.content,
				pinned: n.pinned,
				images,
				createdAt: n.createdAt,
				updatedAt: n.updatedAt,
				deletedAt: n.deletedAt,
			})
		}
		const reminders = [...p.reminders, ...(p.inactiveReminders ?? [])].map(
			r => {
				if (!r.$isLoaded) throw new Error("A reminder could not be loaded.")
				return {
					id: r.$jazz.id,
					text: r.text,
					dueAtDate: r.dueAtDate,
					repeat: r.repeat,
					done: r.done,
					createdAt: r.createdAt,
					updatedAt: r.updatedAt,
					deletedAt: r.deletedAt,
				}
			},
		)
		people.push({
			id: p.$jazz.id,
			name: p.name,
			summary: p.summary,
			createdAt: p.createdAt,
			updatedAt: p.updatedAt,
			deletedAt: p.deletedAt,
			avatar: p.avatar ? await imageData(p.avatar.$jazz.id) : null,
			notes,
			reminders,
		})
	}
	return { type: "tilly", version: 1, people }
}

export async function download(me: Account) {
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(await backup(me))], { type: "application/json" }),
	)
	const link = document.createElement("a")
	link.href = url
	link.download = `${new Date().toISOString().slice(0, 10)}.tilly.json`
	link.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function photo(dataURL: string, owner: Group) {
	if (!/^data:image\/[\w.+-]+;base64,/i.test(dataURL))
		throw new Error("Invalid photo")
	const created = await createImage(await dataURLToFile(dataURL), {
		owner,
		maxSize: 2048,
		progressive: true,
	})
	return created.$jazz.ensureLoaded({ resolve: { $each: true } })
}
function dates(item: {
	createdAt?: Date
	updatedAt?: Date
	deletedAt?: Date
	deleted?: boolean
}) {
	return {
		createdAt: item.createdAt ?? new Date(),
		updatedAt: item.updatedAt ?? new Date(),
		deletedAt: item.deletedAt ?? (item.deleted ? new Date() : undefined),
	}
}
export async function restoreBackup(me: Account, json: unknown) {
	const data = Schema.decodeUnknownSync(FileDataSchema)(json)
	// Build detached groups first. A failed import must leave the live lists alone.
	const restored = []
	for (const p of data.people) {
		if (p.permanentlyDeletedAt) continue
		const owner = Group.create()
		const person = Person.create(
			{
				version: 1,
				name: p.name,
				summary: p.summary,
				notes: [],
				reminders: [],
				...dates(p),
			},
			{ owner },
		)
		if (p.avatar)
			person.$jazz.set("avatar", await photo(p.avatar.dataURL, owner))
		for (const n of p.notes ?? []) {
			if (n.permanentlyDeletedAt) continue
			const images = co.list(co.image()).create([], { owner })
			for (const i of n.images ?? [])
				if (i) images.$jazz.push(await photo(i.dataURL, owner))
			person.notes.$jazz.push(
				Note.create(
					{
						version: 1,
						content: n.content,
						pinned: n.pinned,
						...dates(n),
						images: images.length ? images : undefined,
						imageCount: images.length,
					},
					{ owner },
				),
			)
		}
		for (const r of p.reminders ?? []) {
			if (r.permanentlyDeletedAt) continue
			person.reminders.$jazz.push(
				Reminder.create(
					{
						version: 1,
						text: r.text,
						dueAtDate: r.dueAtDate,
						repeat: r.repeat,
						done: r.done ?? false,
						...dates(r),
					},
					{ owner },
				),
			)
		}
		restored.push(person)
	}
	if (restored.length) me.root.people.$jazz.push(...restored)
}

export async function purge(
	me: Account,
	a: Extract<Action, { _tag: "Purge" | "Erase" }>,
) {
	const root = me.root
	if (a._tag === "Erase") {
		const loaded = await me.$jazz.ensureLoaded({
			resolve: {
				root: { people: { $each: true }, inactivePeople: { $each: true } },
			},
		})
		await permanentlyDeleteAllPeople(loaded)
		root.$jazz.set("people", [])
		root.$jazz.set("inactivePeople", [])
		root.$jazz.delete("assistant")
		return
	}
	const p = [...root.people, ...(root.inactivePeople ?? [])].find(
		p => p.$isLoaded && p.$jazz.id === a.personId,
	)
	if (!p?.$isLoaded) return
	if (!isPersonAdmin(p))
		throw new Error("Only the owner can delete permanently.")
	if (a.kind === "person" && p.deletedAt && p.$jazz.id === a.id) {
		await permanentlyDeletePerson(p)
		removeCoListRefsById(root.people, a.id)
		removeCoListRefsById(root.inactivePeople, a.id)
	}
	if (a.kind === "note") {
		const n = [...p.notes, ...(p.inactiveNotes ?? [])].find(
			n => n.$isLoaded && n.$jazz.id === a.id,
		)
		if (!n?.$isLoaded || !n.deletedAt) return
		await permanentlyDeleteNote(n)
		removeCoListRefsById(p.notes, a.id)
		removeCoListRefsById(p.inactiveNotes, a.id)
	}
	if (a.kind === "reminder") {
		const r = [...p.reminders, ...(p.inactiveReminders ?? [])].find(
			r => r.$isLoaded && r.$jazz.id === a.id,
		)
		if (!r?.$isLoaded || !r.deletedAt) return
		await permanentlyDeleteReminder(r)
		removeCoListRefsById(p.reminders, a.id)
		removeCoListRefsById(p.inactiveReminders, a.id)
	}
}
