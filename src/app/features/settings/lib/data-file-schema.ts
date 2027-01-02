import { Schema as S } from "effect"

const FileDate = S.Union([S.DateFromString, S.DateFromMillis, S.Date])
export const FileAvatarSchema = S.NullOr(
	S.Struct({
		dataURL: S.String,
	}),
)

export const FileNoteSchema = S.Struct({
	id: S.optional(S.String),
	content: S.String,
	pinned: S.optional(S.Boolean),
	images: S.optional(S.Array(FileAvatarSchema)),
	deleted: S.optional(S.Boolean),
	deletedAt: S.optional(FileDate),
	permanentlyDeletedAt: S.optional(FileDate), // legacy, used to skip during import
	createdAt: S.optional(FileDate),
	updatedAt: S.optional(FileDate),
})

export const FileReminderSchema = S.Struct({
	id: S.optional(S.String),
	text: S.String,
	dueAtDate: S.String,
	repeat: S.optional(
		S.Struct({
			interval: S.Finite.check(S.isGreaterThanOrEqualTo(1)),
			unit: S.Literals(["day", "week", "month", "year"]),
		}),
	),
	done: S.optional(S.Boolean),
	deleted: S.optional(S.Boolean),
	deletedAt: S.optional(FileDate),
	permanentlyDeletedAt: S.optional(FileDate), // legacy, used to skip during import
	createdAt: S.optional(FileDate),
	updatedAt: S.optional(FileDate),
})

export const FilePersonSchema = S.Struct({
	id: S.optional(S.String),
	name: S.String,
	summary: S.optional(S.String),
	avatar: S.optional(FileAvatarSchema),
	notes: S.optional(S.Array(FileNoteSchema)),
	reminders: S.optional(S.Array(FileReminderSchema)),
	deleted: S.optional(S.Boolean),
	deletedAt: S.optional(FileDate),
	permanentlyDeletedAt: S.optional(FileDate), // legacy, used to skip during import
	createdAt: S.optional(FileDate),
	updatedAt: S.optional(FileDate),
})

export const FileDataSchema = S.Struct({
	type: S.Literal("tilly"),
	version: S.Literal(1),
	people: S.Array(FilePersonSchema),
})

export type FileData = typeof FileDataSchema.Type
export type FilePerson = typeof FilePersonSchema.Type
export type FileNote = typeof FileNoteSchema.Type
export type FileReminder = typeof FileReminderSchema.Type
