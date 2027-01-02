import { Schema as S } from "effect"
import { co } from "jazz-tools"
import { Person, isDeleted } from "#shared/schema/user"
import { defineTool, type Worker } from "#shared/tools/define-tool"

export {
	listPeople,
	getPersonDetails,
	createListPeopleTool,
	createGetPersonDetailsTool,
}

let personListItem = S.Struct({
	id: S.String,
	name: S.String,
	summary: S.NullOr(S.String),
	deletedAt: S.optional(S.Date),
})

let listPeopleInput = S.Struct({
	search: S.optional(S.String).annotate({
		description:
			"Optional search query to filter people by names and summaries",
	}),
	includeDeleted: S.optional(S.Boolean).annotate({
		description: "Include deleted people in results",
	}),
})

let listPeopleOutput = S.Struct({
	people: S.Array(personListItem),
	count: S.Finite,
	searchQuery: S.optional(S.String),
})

async function listPeople(
	worker: Worker,
	input: typeof listPeopleInput.Type,
): Promise<typeof listPeopleOutput.Type> {
	let me = await worker.$jazz.ensureLoaded({
		resolve: {
			root: { people: { $each: true }, inactivePeople: { $each: true } },
		},
	})
	if (!me.root.people) throw new Error("No people data available")

	let peopleToSearch = input.includeDeleted
		? [...me.root.people, ...(me.root.inactivePeople || [])]
		: me.root.people

	let allPeople = peopleToSearch
		.filter(person => person != null)
		.filter(person => input.includeDeleted || !isDeleted(person))

	let matched = input.search ? searchPeople(allPeople, input.search) : allPeople

	let people = matched.map(person => ({
		id: person.$jazz.id,
		name: person.name,
		summary: person.summary || null,
		deletedAt: person.deletedAt,
	}))

	return { people, count: people.length, searchQuery: input.search }
}

let createListPeopleTool = defineTool("listPeople", {
	description:
		"List people with their ID, name, and summary. Optionally search people by names and summaries.",
	input: listPeopleInput,
	output: listPeopleOutput,
	serverOp: listPeople,
})

function searchPeople(
	people: Array<co.loaded<typeof Person>>,
	searchName: string,
) {
	let validPeople = people.filter(person => person?.name)
	let searchLower = searchName.toLowerCase().trim()

	return validPeople
		.filter(person => {
			let nameMatch = person.name.toLowerCase().includes(searchLower)
			let summaryMatch =
				person.summary?.toLowerCase().includes(searchLower) || false
			return nameMatch || summaryMatch
		})
		.slice(0, 3)
}

let getPersonDetailsInput = S.Struct({
	personId: S.String.annotate({
		description: "The unique ID of the person to retrieve details for",
	}),
	search: S.optional(S.String).annotate({
		description:
			"Optional search query to filter notes and reminders by content",
	}),
	includeDeletedNotes: S.optional(S.Boolean).annotate({
		description: "Include deleted notes in results",
	}),
	includeDeletedReminders: S.optional(S.Boolean).annotate({
		description: "Include deleted reminders in results",
	}),
})

let personDetailsOutput = S.Struct({
	personId: S.String,
	name: S.String,
	summary: S.optional(S.String),
	deletedAt: S.optional(S.String),
	notes: S.Array(
		S.Struct({
			id: S.String,
			title: S.String,
			content: S.String,
			pinned: S.Boolean,
			deletedAt: S.optional(S.String),
			createdAt: S.String,
			updatedAt: S.String,
		}),
	),
	reminders: S.Array(
		S.Struct({
			id: S.String,
			text: S.String,
			dueAtDate: S.String,
			deletedAt: S.optional(S.String),
			createdAt: S.String,
			updatedAt: S.String,
		}),
	),
})

async function getPersonDetails(
	worker: Worker,
	input: typeof getPersonDetailsInput.Type,
): Promise<typeof personDetailsOutput.Type> {
	let fullPerson = await Person.load(input.personId, {
		resolve: {
			reminders: { $each: true },
			notes: { $each: true },
		},
		loadAs: worker,
	})
	if (!fullPerson.$isLoaded)
		throw new Error(`Person with ID "${input.personId}" not found`)

	let filteredNotes =
		fullPerson.notes?.filter(n => {
			if (!n) return false
			if (!input.includeDeletedNotes && isDeleted(n)) return false
			return true
		}) || []

	let filteredReminders =
		fullPerson.reminders?.filter(r => {
			if (!r) return false
			if (!input.includeDeletedReminders && isDeleted(r)) return false
			if (!input.includeDeletedReminders && r.done) return false
			return true
		}) || []

	if (input.search) {
		let searchLower = input.search.toLowerCase()
		filteredNotes = filteredNotes.filter(note =>
			note.content.toLowerCase().includes(searchLower),
		)
		filteredReminders = filteredReminders.filter(reminder =>
			reminder.text.toLowerCase().includes(searchLower),
		)
	}

	return {
		personId: fullPerson.$jazz.id,
		name: fullPerson.name,
		summary: fullPerson.summary,
		deletedAt: fullPerson.deletedAt?.toISOString(),
		notes: filteredNotes.map(n => ({
			id: n.$jazz.id,
			title: n.title || "",
			content: n.content,
			pinned: n.pinned || false,
			deletedAt: n.deletedAt?.toISOString(),
			createdAt: n.createdAt.toISOString(),
			updatedAt: n.updatedAt.toISOString(),
		})),
		reminders: filteredReminders.map(r => ({
			id: r.$jazz.id,
			text: r.text,
			dueAtDate: r.dueAtDate,
			deletedAt: r.deletedAt?.toISOString(),
			createdAt: r.createdAt.toISOString(),
			updatedAt: r.updatedAt.toISOString(),
		})),
	}
}

let createGetPersonDetailsTool = defineTool("getPersonDetails", {
	description:
		"Get detailed information for a specific person by their ID. Returns the person's full data including all notes and reminders. Optionally filter notes and reminders using a search query.",
	input: getPersonDetailsInput,
	output: personDetailsOutput,
	serverOp: getPersonDetails,
})
