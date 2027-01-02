import { Schema as S } from "effect"
import { co } from "jazz-tools"
import { createImage } from "jazz-tools/media"
import { Note, Person } from "#shared/schema/user"
import {
	defineTool,
	createdSchema,
	type Created,
	type Worker,
} from "#shared/tools/define-tool"

export { createNote, createAddNoteTool, noteCurrent }

let noteCurrent = S.Struct({
	noteId: S.String,
	personId: S.String,
	title: S.optional(S.String),
	content: S.String,
	pinned: S.Boolean,
	imageCount: S.optional(S.Finite),
	createdAt: S.String,
	updatedAt: S.String,
	deletedAt: S.optional(S.String),
})

type NoteCurrent = typeof noteCurrent.Type

let createNoteInput = S.Struct({
	personId: S.String.annotate({ description: "The person's ID" }),
	title: S.optional(S.String).annotate({
		description: "A short title for the note",
	}),
	content: S.String.annotate({
		description: "The note content. Supports markdown formatting.",
	}),
	pinned: S.optional(S.Boolean).annotate({
		description: "Whether to pin this note for prominent display",
	}),
})

type CreateNoteInput = typeof createNoteInput.Type & {
	createdAt?: Date
	imageFiles?: File[]
}

async function createNote(
	worker: Worker,
	input: CreateNoteInput,
): Promise<Created<NoteCurrent>> {
	let person = await Person.load(input.personId, {
		resolve: { notes: { $each: true } },
		loadAs: worker,
	})
	if (!person.$isLoaded) throw errors.PERSON_NOT_FOUND

	let now = new Date()
	let note = Note.create(
		{
			version: 1,
			title: input.title,
			content: input.content,
			pinned: input.pinned ?? false,
			createdAt: input.createdAt ?? now,
			updatedAt: now,
		},
		person.$jazz.owner,
	)

	if (input.imageFiles && input.imageFiles.length > 0) {
		let imageList = co.list(co.image()).create([], person.$jazz.owner)
		for (let file of input.imageFiles.slice(0, 10)) {
			let image = await createImage(file, {
				owner: person.$jazz.owner,
				maxSize: 2048,
				placeholder: "blur",
				progressive: true,
			})
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			imageList.$jazz.push(image as any)
		}
		note.$jazz.set("images", imageList)
		note.$jazz.set("imageCount", imageList.length)
	}

	person.notes.$jazz.push(note)
	person.$jazz.set("updatedAt", new Date())

	return {
		operation: "create",
		current: {
			noteId: note.$jazz.id,
			personId: input.personId,
			title: note.title,
			content: note.content,
			pinned: note.pinned ?? false,
			imageCount: note.imageCount,
			createdAt: note.createdAt.toISOString(),
			updatedAt: note.updatedAt.toISOString(),
			deletedAt: note.deletedAt?.toISOString(),
		},
	}
}

let errors = {
	PERSON_NOT_FOUND: "person not found",
} as const

let createAddNoteTool = defineTool("addNote", {
	description: "Add a note to a person using their ID",
	input: createNoteInput,
	output: createdSchema(noteCurrent),
	serverOp: createNote,
})
