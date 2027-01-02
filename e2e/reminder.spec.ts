import { expect, test } from "@playwright/test"
import { bootApp, skipTourIfShown, gotoPeople } from "./setup-helpers"
import { createPerson } from "./person-helpers"
import { testIds } from "../src/shared/lib/test-ids"
import {
	createReminder,
	deleteReminder,
	editReminder,
	listReminders,
	markReminderDone,
} from "./reminder-helpers"

test("completing a daily reminder offers Undo and restores its date", async ({
	page,
}) => {
	await page.goto("/app/people")
	await createPerson(page, { name: "Jo" })
	await page.locator(".switcher summary").click()
	await page.getByTestId(testIds.person.remindersTab).click()
	await page.getByTestId(testIds.reminder.newButton).click()
	await page.getByTestId(testIds.reminder.formTextInput).fill("Call Jo")
	await page.getByTestId(testIds.reminder.formDueInput).fill("2027-01-02")
	await page.getByRole("switch").check()
	await page.getByTestId(testIds.reminder.formSubmit).click()
	const row = page.getByTestId(testIds.reminder.listItem)
	await expect(row).toContainText("1/2/2027")
	await row.click()
	await row.getByTestId(testIds.reminder.doneToggle).click()
	await expect(row).toContainText("1/3/2027")
	const undo = page.getByRole("button", { name: "Undo" })
	await expect(undo).toBeInViewport()
	await undo.click()
	await expect(row).toContainText("1/2/2027")
})

test("reminder CRUD on a person: create → edit → delete", async ({ page }) => {
	await bootApp(page)
	await skipTourIfShown(page)
	await gotoPeople(page)

	let suffix = Date.now().toString(36)
	let person = await createPerson(page, { name: `Reminder Owner ${suffix}` })

	let tomorrow = new Date()
	tomorrow.setDate(tomorrow.getDate() + 1)
	let due = tomorrow.toISOString().slice(0, 10)

	let reminder = await createReminder(page, {
		personId: person.id,
		text: "call back later",
		dueAtDate: due,
	})
	expect(reminder.id).toMatch(/^co_/)

	await editReminder(page, {
		personId: person.id,
		reminderId: reminder.id,
		text: "call back tomorrow",
	})

	let active = await listReminders(page, { personId: person.id })
	expect(
		active.items.some(r => r.id === reminder.id && r.status === "active"),
	).toBe(true)

	await deleteReminder(page, {
		personId: person.id,
		reminderId: reminder.id,
	})

	let final = await listReminders(page, { personId: person.id })
	let stillActive = final.items.find(
		r => r.id === reminder.id && r.status === "active",
	)
	expect(stillActive).toBeUndefined()
})

test("reminder mark done: create → mark done removes from active", async ({
	page,
}) => {
	await bootApp(page)
	await skipTourIfShown(page)
	await gotoPeople(page)

	let suffix = Date.now().toString(36)
	let person = await createPerson(page, {
		name: `Reminder DoneOwner ${suffix}`,
	})

	let tomorrow = new Date()
	tomorrow.setDate(tomorrow.getDate() + 1)
	let due = tomorrow.toISOString().slice(0, 10)

	let reminder = await createReminder(page, {
		personId: person.id,
		text: "do the thing",
		dueAtDate: due,
	})

	await markReminderDone(page, {
		personId: person.id,
		reminderId: reminder.id,
	})

	let final = await listReminders(page, { personId: person.id })
	let stillActive = final.items.find(
		r => r.id === reminder.id && r.status === "active",
	)
	expect(stillActive).toBeUndefined()
})
