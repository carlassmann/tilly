import { expect, test } from "@playwright/test"
import { bootApp, skipTourIfShown, gotoPeople } from "./setup-helpers"
import { testIds } from "../src/shared/lib/test-ids"
import {
	createPerson,
	deletePerson,
	listPeople,
	openPerson,
	updatePerson,
} from "./person-helpers"

test("person CRUD: create → read → update → delete → restore", async ({
	page,
}) => {
	await bootApp(page)
	await skipTourIfShown(page)
	await gotoPeople(page)

	let suffix = Date.now().toString(36)
	let created = await createPerson(page, {
		name: `E2E Person ${suffix}`,
		summary: "test subject",
	})
	expect(created.id).toMatch(/^co_/)

	await gotoPeople(page)
	let listed = await listPeople(page)
	expect(
		listed.items.some(p => p.id === created.id && p.status === "active"),
	).toBe(true)

	let read = await openPerson(page, { personId: created.id })
	expect(read.name).toBe(`E2E Person ${suffix}`)

	let newName = `E2E Person ${suffix} updated`
	await updatePerson(page, { personId: created.id, name: newName })

	let reread = await openPerson(page, { personId: created.id })
	expect(reread.name).toBe(newName)

	await deletePerson(page, { personId: created.id })
	await expect(page.locator("[data-person-status=active]")).toHaveCount(0)
	await page.getByRole("button", { name: "Undo" }).click()
	await expect(page.getByRole("link", { name: newName }).first()).toBeVisible()
	await gotoPeople(page)
	await expect(
		page.locator(`[data-person-id="${created.id}"]`),
	).toHaveAttribute("data-person-status", "active")
})

test("person actions, list membership, edit Undo and trash restore", async ({
	page,
}) => {
	await page.goto("/app/people")
	const { id } = await createPerson(page, {
		name: "Jo",
		summary: "Designer #travel",
	})
	const actions = page.getByTestId(testIds.person.actionsTrigger)
	const dialog = page.getByRole("dialog")
	const dismiss = async () => {
		// Jazz updates the visible summary before confirming local storage.
		await expect(dialog.getByRole("button", { name: "Close" })).toBeEnabled()
		await page.keyboard.press("Escape")
		await expect(dialog).toHaveCount(0)
	}
	const choose = async (name: string) =>
		dialog.getByRole("button", { name, exact: true }).click()
	await actions.click()
	await choose("Share")
	await expect(dialog.getByRole("button", { name: "Sign In" })).toBeVisible()
	await dismiss()
	await actions.click()
	await choose("Manage Lists")
	await choose("Remove")
	await expect(page.getByTestId(testIds.person.detailSummary)).toHaveText(
		"Designer",
	)
	await dismiss()
	await updatePerson(page, { personId: id, name: "Jo Updated" })
	await page.getByRole("button", { name: "Undo" }).click()
	await expect(page.getByTestId(testIds.person.detailName)).toHaveText("Jo")
	await expect(page.getByText("Saved", { exact: true })).toBeVisible()
	await deletePerson(page, { personId: id })
	await page.locator('summary[aria-label="Lists"]').click()
	await page.getByRole("menuitemradio", { name: "Deleted" }).click()
	await page.keyboard.press("Escape")
	await page.getByTestId(testIds.person.listItem).click()
	await expect(dialog).toHaveAccessibleName("Restore Jo")
	await page.getByTestId(testIds.person.restoreButton).click()
	await expect(dialog).toHaveCount(0)
	await expect(page.getByText("Person restored", { exact: true })).toBeVisible()
})
