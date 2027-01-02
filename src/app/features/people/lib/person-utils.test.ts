import { expect, test } from "bun:test"
import { setActiveAccount } from "jazz-tools/testing"
import { Person } from "#shared/schema/user"
import {
	createAccount,
	requireLoaded,
	seedPerson,
} from "#shared/tools/test-helpers"
import { isPersonAdmin, getPersonOwnerName } from "#shared/lib/person-utils"

test("isPersonAdmin", async () => {
	let owner = await createAccount({ isCurrentActive: true })
	let person = await seedPerson(owner, { name: "Ada" })
	let table = [`admin creator -> ${isPersonAdmin(person)}`]
	let collaborator = await createAccount()
	let shared = await seedPerson(owner, {
		name: "Shared",
		sharedWith: collaborator,
	})
	await owner.$jazz.waitForAllCoValuesSync()
	setActiveAccount(collaborator)
	let loaded = requireLoaded(
		await Person.load(shared.$jazz.id),
		"shared person",
	)
	table.push(`writer collaborator -> ${isPersonAdmin(loaded)}`)
	expect(table).toMatchInlineSnapshot(`
		[
		  "admin creator -> true",
		  "writer collaborator -> false",
		]
	`)
})

test("getPersonOwnerName returns the admin's profile name for a group-owned person", async () => {
	let owner = await createAccount({ isCurrentActive: true })
	let { profile } = await owner.$jazz.ensureLoaded({
		resolve: { profile: true },
	})
	profile.$jazz.set("name", "Olivia Owner")
	let person = await seedPerson(owner, { name: "Ada" })
	expect(await getPersonOwnerName(person)).toMatchInlineSnapshot(
		`"Olivia Owner"`,
	)
})
