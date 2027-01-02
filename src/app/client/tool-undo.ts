import { Schema as S } from "effect"
import { personCurrent } from "#shared/tools/person-create"
import { noteCurrent } from "#shared/tools/note-create"
import { reminderCurrent } from "#shared/tools/reminder-create"
import type { Entry } from "./model"

const operation = S.Literals(["create", "update", "delete"])
export const ToolUndo = S.Union([
	S.Struct({
		kind: S.Literal("person"),
		operation,
		current: personCurrent,
		previous: S.optional(personCurrent),
	}),
	S.Struct({
		kind: S.Literal("note"),
		operation,
		current: noteCurrent,
		previous: S.optional(noteCurrent),
	}),
	S.Struct({
		kind: S.Literal("reminder"),
		operation,
		current: reminderCurrent,
		previous: S.optional(reminderCurrent),
	}),
])
type ToolUndo = typeof ToolUndo.Type
const mutations = new Map<string, [Entry["kind"], typeof operation.Type]>([
	["tool-createPerson", ["person", "create"]],
	["tool-updatePerson", ["person", "update"]],
	["tool-deletePerson", ["person", "delete"]],
	["tool-addNote", ["note", "create"]],
	["tool-editNote", ["note", "update"]],
	["tool-deleteNote", ["note", "delete"]],
	["tool-addReminder", ["reminder", "create"]],
	["tool-updateReminder", ["reminder", "update"]],
	["tool-removeReminder", ["reminder", "delete"]],
])

export function toolUndo(type: string, output: unknown) {
	const mutation = mutations.get(type)
	if (!mutation || !output || typeof output !== "object") return
	const [kind, operation] = mutation
	const change = { ...output, kind, operation }
	if (!S.is(ToolUndo)(change)) return
	if (operation === "update" && !change.previous) return
	if (change.previous && change.previous.personId !== change.current.personId)
		return
	if (
		change.kind === "note" &&
		change.previous &&
		change.previous.noteId !== change.current.noteId
	)
		return
	if (
		change.kind === "reminder" &&
		change.previous &&
		change.previous.reminderId !== change.current.reminderId
	)
		return
	return change
}

// Old conversations can predate later edits, including edits from another device.
export function undoTarget(entries: readonly Entry[], change: ToolUndo) {
	const id =
		change.kind === "person"
			? change.current.personId
			: change.kind === "note"
				? change.current.noteId
				: change.current.reminderId
	const entry = entries.find(
		e =>
			e.id === id &&
			e.personId === change.current.personId &&
			e.kind === change.kind,
	)
	if (
		!entry ||
		entry.updated !== Date.parse(change.current.updatedAt) ||
		entry.deleted !== (change.operation === "delete")
	)
		return
	if (entry.kind === "person" && entry.shared && change.operation !== "update")
		return
	switch (change.kind) {
		case "person":
			if (
				entry.name !== change.current.name ||
				entry.content !== (change.current.summary ?? "")
			)
				return
			break
		case "note":
			if (
				entry.content !== change.current.content ||
				entry.pinned !== change.current.pinned
			)
				return
			break
		case "reminder":
			if (
				entry.content !== change.current.text ||
				entry.date !== change.current.dueAtDate ||
				entry.done !== change.current.done
			)
				return
	}
	return entry
}
