import { Schema as S } from "effect"
import { Group, co } from "jazz-tools"
import { createImage } from "jazz-tools/media"
import { Person, Note, Reminder } from "#shared/schema/user"
import { personSummaryGuidance } from "#shared/tools/person-summary-guidance"
import {
	clientTool,
	createdSchema,
	type Created,
	type Worker,
} from "#shared/tools/define-tool"

export { createPerson, createPersonTool, personCurrent }

let personCurrent = S.Struct({
	personId: S.String,
	name: S.String,
	summary: S.optional(S.String),
	createdAt: S.String,
	updatedAt: S.String,
	deletedAt: S.optional(S.String),
})

type PersonCurrent = typeof personCurrent.Type

let createPersonInput = S.Struct({
	name: S.String.annotate({ description: "The person's name" }),
	summary: S.optional(S.String).annotate({
		description: personSummaryGuidance,
	}),
})

type CreatePersonInput = typeof createPersonInput.Type & {
	avatarFile?: File | null
}

async function createPerson(
	worker: Worker,
	input: CreatePersonInput,
): Promise<Created<PersonCurrent>> {
	let account = await worker.$jazz.ensureLoaded({
		resolve: { root: { people: { $each: true } } },
	})
	if (!account.$isLoaded) throw errors.USER_ACCOUNT_NOT_FOUND

	let now = new Date()
	let group = Group.create()
	let person = Person.create(
		{
			version: 1,
			name: input.name,
			summary: input.summary,
			notes: co.list(Note).create([], group),
			reminders: co.list(Reminder).create([], group),
			createdAt: now,
			updatedAt: now,
		},
		group,
	)

	if (input.avatarFile) {
		try {
			let avatar = await createImage(input.avatarFile, {
				owner: group,
				maxSize: 2048,
				placeholder: "blur",
				progressive: true,
			})
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			person.$jazz.set("avatar", avatar as any)
		} catch (error) {
			console.warn("Failed to create avatar:", error)
		}
	} else if (input.avatarFile === null) {
		person.$jazz.delete("avatar")
	}

	account.root.people.$jazz.push(person)

	return {
		operation: "create",
		current: {
			personId: person.$jazz.id,
			name: person.name,
			summary: person.summary,
			createdAt: person.createdAt.toISOString(),
			updatedAt: person.updatedAt.toISOString(),
		},
	}
}

let errors = {
	USER_ACCOUNT_NOT_FOUND: "user account not found",
} as const

let createPersonTool = clientTool("createPerson", {
	description: "Create a new person in the CRM",
	input: createPersonInput,
	output: createdSchema(personCurrent),
})
