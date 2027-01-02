import { test, expect } from "@playwright/test"
import { testIds } from "../src/shared/lib/test-ids"
import { createPerson } from "./person-helpers"

test("malformed invitations and signed-out invitations offer different ways forward", async ({
	page,
}) => {
	await page.goto("/app/invite#bad")
	await expect(
		page.getByRole("heading", { name: "Invalid invite link" }),
	).toBeVisible()
	await page.getByRole("button", { name: "Go to People" }).click()
	await expect(page).toHaveURL(/\/app\/people$/)
	await page.goto(
		"/app/invite#/person/co_test/invite/co_group/inviteSecret_demo",
	)
	await expect(
		page.getByRole("heading", { name: "Sign in to accept invite" }),
	).toBeVisible()
	await expect(page.getByRole("button", { name: "Sign Up" })).toBeVisible()
})

test("avatar crop can be cancelled, retried and saved", async ({ page }) => {
	await page.goto("/app/people")
	await page.getByTestId(testIds.person.newButton).click()
	await page.getByTestId(testIds.person.formNameInput).fill("Jo")
	const input = page.locator("dialog.sheet input[type=file]")
	const crop = page.getByRole("dialog", { name: "Crop Avatar" })
	await input.setInputFiles("public/app/icons/icon-192x192.png")
	await expect(crop).toBeVisible()
	await page.keyboard.press("Escape")
	await expect(crop).toBeHidden()
	await input.setInputFiles("public/app/icons/icon-192x192.png")
	await crop.getByRole("slider").press("End")
	await crop.locator("canvas").press("ArrowLeft")
	await crop.getByRole("button", { name: "Crop", exact: true }).click()
	await expect(crop).toBeHidden()
	await page.getByTestId(testIds.person.formSubmit).click()
	await expect(page.locator("img.photo")).toBeVisible()
})

test("offline reload on a mobile deep link", async ({ page, context }) => {
	test.skip(!process.env.TILLY_TEST_OFFLINE, "Requires a built service worker")
	await page.setViewportSize({ width: 375, height: 812 })
	await page.goto("/app/people")
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
	await context.setOffline(true)
	let { id } = await createPerson(page, { name: "Offline friend" })
	await page.reload()
	await expect(page.getByTestId(testIds.person.detailName)).toHaveText(
		"Offline friend",
	)
	await expect(page).toHaveURL(new RegExp(`/app/people/${id}`))
	await expect(page.getByText("Offline", { exact: true })).toBeVisible()
	await page.getByTestId(testIds.note.newButton).click()
	await page
		.getByTestId(testIds.note.formContentInput)
		.fill("**Lunch** [tomorrow](https://example.com)")
	await page.getByTestId(testIds.note.formSubmit).click()
	await expect(page.getByTestId(testIds.note.formSubmit)).toBeHidden()
	await page.reload()
	await page.getByTestId(testIds.note.listItem).click()
	await expect(page.getByRole("link", { name: "tomorrow" })).toHaveAttribute(
		"href",
		"https://example.com",
	)
	await expect(
		page.getByTestId(testIds.note.content).locator("strong"),
	).toHaveText("Lunch")
})

test("the guided tour keeps the new person through both journal steps", async ({
	page,
}) => {
	await page.goto("/app/tour?step=2")
	await page.locator(".tour-step button").click()
	await page.getByTestId(testIds.person.formNameInput).fill("Jo")
	await page.keyboard.press("Control+Enter")
	await expect(page).toHaveURL(/step=3&person=co_/)
	const person = new URL(page.url()).searchParams.get("person")
	await page.locator(".tour-step button").click()
	await page.getByTestId(testIds.note.formContentInput).fill("Grows tomatoes")
	await page.keyboard.press("Control+Enter")
	await expect(page).toHaveURL(new RegExp(`step=4&person=${person}`))
	await page.locator(".tour-step button").click()
	await page.getByTestId(testIds.reminder.formTextInput).fill("Bring seeds")
	await page.getByTestId(testIds.reminder.formSubmit).click()
	await expect(page).toHaveURL(new RegExp(`step=5&person=${person}`))
	await page.locator(".tour-step button").click()
	await expect(page).toHaveURL(/settings$/)
	await page.goto(`/app/people/${person}`)
	await expect(page.getByTestId(testIds.note.content)).toContainText(
		"Grows tomatoes",
	)
	await page.locator(".switcher summary").click()
	await page.getByTestId(testIds.person.remindersTab).click()
	await expect(page.getByTestId(testIds.reminder.text)).toContainText(
		"Bring seeds",
	)
	await page.goBack()
	await expect(page).toHaveURL(/settings$/)
})

test("long lists scroll, search and return from person detail", async ({
	page,
}) => {
	await page.goto("/app/settings")
	const people = Array.from({ length: 120 }, (_, i) => ({
		name: `Jo ${String(i).padStart(3, "0")}`,
		summary: "Designer #studio, Berlin",
		updatedAt: Date.now() - i * 60000,
	}))
	await page.locator("input[type=file]").setInputFiles({
		name: "people.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify({ type: "tilly", version: 1, people })),
	})
	await page.getByRole("button", { name: "Confirm", exact: true }).click()
	await expect(page.getByRole("link", { name: "Jo 000" }).last()).toBeVisible()
	const search = page.getByRole("searchbox")
	await search.fill("Designer")
	await expect.poll(() => page.locator("article").count()).toBeLessThan(50)
	await page.evaluate(() =>
		window.scrollTo(0, document.documentElement.scrollHeight),
	)
	const last = page.getByRole("link", { name: "Jo 119" }).last()
	await expect(last).toBeVisible()
	await last.click()
	await expect(page.getByTestId(testIds.person.detailName)).toHaveText("Jo 119")
	await page.goBack()
	await expect(search).toHaveValue("Designer")
	await expect(last).toBeInViewport()
	await search.fill("Jo 012")
	await expect(page.locator("article")).toHaveCount(1)
	await expect(page.getByRole("link", { name: "Jo 012" }).last()).toBeVisible()
})
