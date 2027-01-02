export {
	removeTagFromDeselectedPeople,
	addTagToNewlySelectedPeople,
	renameTagForRemainingPeople,
	normalizeHashtag,
	removeHashtagFromSummary,
	addHashtagToSummary,
	replaceHashtagInSummary,
}

import type { Loaded } from "jazz-tools"
import { UserAccount } from "#shared/schema/user"
import { updatePerson } from "#shared/tools/person-update"

type PersonEntry = {
	$jazz: { id: string }
	name: string
	summary?: string
}

async function removeTagFromDeselectedPeople({
	oldTag,
	selectedPeople,
	peopleInList,
	me,
}: {
	oldTag: string
	selectedPeople: Set<string>
	peopleInList: PersonEntry[]
	me: Loaded<typeof UserAccount>
}) {
	let deselected = peopleInList.filter(p => !selectedPeople.has(p.$jazz.id))

	for (let person of deselected) {
		let newSummary = removeHashtagFromSummary(person.summary, oldTag)
		await updatePerson(me, { personId: person.$jazz.id, summary: newSummary })
	}
}

async function addTagToNewlySelectedPeople({
	oldTag,
	newTag,
	selectedPeople,
	initialSelectedPeople,
	allPeople,
	me,
}: {
	oldTag: string
	newTag: string
	selectedPeople: Set<string>
	initialSelectedPeople: Set<string>
	allPeople: PersonEntry[]
	me: Loaded<typeof UserAccount>
}) {
	for (let person of allPeople) {
		let personId = person.$jazz.id
		if (!selectedPeople.has(personId) || initialSelectedPeople.has(personId))
			continue
		let withoutOldTag = oldTag
			? removeHashtagFromSummary(person.summary, oldTag)
			: person.summary
		let newSummary = addHashtagToSummary(withoutOldTag, newTag)

		await updatePerson(me, { personId, summary: newSummary })
	}
}

async function renameTagForRemainingPeople({
	oldTag,
	newTag,
	selectedPeople,
	peopleInList,
	me,
}: {
	oldTag: string
	newTag: string
	selectedPeople: Set<string>
	peopleInList: PersonEntry[]
	me: Loaded<typeof UserAccount>
}) {
	let remaining = peopleInList.filter(p => selectedPeople.has(p.$jazz.id))

	for (let person of remaining) {
		let newSummary = replaceHashtagInSummary(person.summary, oldTag, newTag)
		await updatePerson(me, { personId: person.$jazz.id, summary: newSummary })
	}
}

function normalizeHashtag(name: string) {
	return `#${name.toLowerCase().replace(/[^a-z0-9_]/g, "")}`
}

function removeHashtagFromSummary(
	summary: string | undefined,
	hashtag: string,
): string {
	if (!summary || !hashtag) return summary ?? ""
	let escaped = hashtag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
	// Only tidy spaces bordering a removed tag, never the rest of the journal.
	return summary.replace(
		new RegExp(
			`(^|[ \\t]+)${escaped}(?![a-z0-9_])(?:[ \\t]+${escaped}(?![a-z0-9_]))*([ \\t]*)`,
			"gim",
		),
		(_, before, after) => (before && after ? " " : ""),
	)
}

function addHashtagToSummary(
	summary: string | undefined,
	hashtag: string,
): string {
	let current = summary?.trim() || ""
	return current ? `${current} ${hashtag}` : hashtag
}

function replaceHashtagInSummary(
	summary: string | undefined,
	oldTag: string,
	newTag: string,
): string {
	if (!summary || !oldTag) return summary ?? ""
	let escaped = oldTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
	return summary.replace(
		new RegExp(`(?<!\\S)${escaped}(?![a-z0-9_])`, "gi"),
		newTag,
	)
}
