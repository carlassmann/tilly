import { expect, test } from "@playwright/test"
import { testIds } from "../src/shared/lib/test-ids"
import { createPerson } from "./person-helpers"

test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { width: 390, height: 844 },
})

test("touch gestures distinguish reveal, commit, rebound and dismiss", async ({
	page,
}) => {
	const client = await page.context().newCDPSession(page)
	async function drag(selector: string, dx: number, dy: number) {
		const box = await page.locator(selector).first().boundingBox()
		if (!box) throw Error(`Missing ${selector}`)
		const start = {
			x: box.x + box.width * (dx > 0 ? 0.15 : 0.5),
			y: box.y + box.height / 2,
		}
		await client.send("Input.dispatchTouchEvent", {
			type: "touchStart",
			touchPoints: [start],
		})
		for (let i = 1; i <= 10; i++)
			await client.send("Input.dispatchTouchEvent", {
				type: "touchMove",
				touchPoints: [
					{ x: start.x + (dx * i) / 10, y: start.y + (dy * i) / 10 },
				],
			})
		await client.send("Input.dispatchTouchEvent", {
			type: "touchEnd",
			touchPoints: [],
		})
	}
	await page.goto("/app/people")
	await createPerson(page, { name: "Emma", summary: "Designer" })
	await page.getByTestId(testIds.nav.peopleTab).tap()
	await expect(page.locator(".front")).toBeVisible()
	await drag(".front", 90, 0)
	await expect(page.locator(".right-swipe")).toHaveJSProperty("inert", false)
	await expect(page.locator("dialog")).toHaveCount(0)
	await drag(".front", 195, 0)
	const sheet = page.locator("dialog")
	await expect(sheet).toBeVisible()
	await expect(page.getByTestId(testIds.note.formContentInput)).toBeVisible()
	await sheet.evaluate(async node =>
		Promise.allSettled(node.getAnimations().map(a => a.finished)),
	)
	await drag(".handle", 0, 70)
	await expect(sheet).toHaveCSS("translate", "none")
	await sheet.evaluate(async node =>
		Promise.allSettled(node.getAnimations().map(a => a.finished)),
	)
	await drag(".handle", 0, 135)
	await expect(sheet).toHaveCount(0)
})

test("reduced motion skips the sheet transition and Escape dismisses", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" })
	await page.goto("/app/people")
	const sheet = page.locator("dialog")
	await page.getByTestId(testIds.person.newButton).tap()
	await expect(sheet).toHaveCSS("animation-name", "none")
	await page.keyboard.press("Escape")
	await expect(sheet).toHaveCount(0)
})

test("reselecting a tab scrolls to the top without resetting search", async ({
	page,
}) => {
	await page.goto("/app/people")
	await createPerson(page, { name: "Emma", summary: "Designer" })
	const people = page.getByTestId(testIds.nav.peopleTab)
	await people.tap()
	const search = page.getByRole("searchbox")
	await expect(search).toBeVisible()
	await page.keyboard.type("Em")
	await expect(search).toHaveValue("Em")
	await search.blur()
	await page.addStyleTag({ content: "main {min-height:200vh}" })
	await page.evaluate(() => window.scrollTo(0, 400))
	await people.tap()
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
	await expect(search).toHaveValue("Em")
})
