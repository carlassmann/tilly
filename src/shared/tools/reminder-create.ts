import { Schema as S } from "effect"
import { Person, Reminder } from "#shared/schema/user"
import {
	defineTool,
	createdSchema,
	type Created,
	type Worker,
} from "#shared/tools/define-tool"

export { createReminder, createAddReminderTool, reminderCurrent }

let repeatSchema = S.Struct({
	interval: S.Finite.check(S.isGreaterThanOrEqualTo(1)),
	unit: S.Literals(["day", "week", "month", "year"]),
})

let reminderCurrent = S.Struct({
	reminderId: S.String,
	personId: S.String,
	text: S.String,
	dueAtDate: S.String,
	repeat: S.optional(repeatSchema),
	done: S.Boolean,
	createdAt: S.String,
	updatedAt: S.String,
	deletedAt: S.optional(S.String),
})

type ReminderCurrent = typeof reminderCurrent.Type

let createReminderInput = S.Struct({
	personId: S.String.annotate({ description: "The person's ID" }),
	text: S.String.annotate({ description: "The reminder text" }),
	dueAtDate: S.String.annotate({
		description: "Due date as a date string (e.g., '2025-07-18')",
	}),
	repeat: S.optional(repeatSchema).annotate({
		description: "Optional repeat configuration",
	}),
})

async function createReminder(
	worker: Worker,
	input: typeof createReminderInput.Type,
): Promise<Created<ReminderCurrent>> {
	let person = await Person.load(input.personId, {
		resolve: { reminders: { $each: true } },
		loadAs: worker,
	})
	if (!person.$isLoaded) throw errors.PERSON_NOT_FOUND

	let now = new Date()
	let reminder = Reminder.create(
		{
			version: 1,
			text: input.text,
			dueAtDate: input.dueAtDate,
			repeat: input.repeat,
			done: false,
			createdAt: now,
			updatedAt: now,
		},
		person.$jazz.owner,
	)

	person.reminders.$jazz.push(reminder)
	person.$jazz.set("updatedAt", new Date())

	return {
		operation: "create",
		current: {
			reminderId: reminder.$jazz.id,
			personId: input.personId,
			text: reminder.text,
			dueAtDate: reminder.dueAtDate,
			repeat: reminder.repeat,
			done: reminder.done,
			createdAt: reminder.createdAt.toISOString(),
			updatedAt: reminder.updatedAt.toISOString(),
		},
	}
}

let errors = {
	PERSON_NOT_FOUND: "person not found",
} as const

let createAddReminderTool = defineTool("addReminder", {
	description: "Add a reminder for a person using their ID",
	input: createReminderInput,
	output: createdSchema(reminderCurrent),
	serverOp: createReminder,
})
