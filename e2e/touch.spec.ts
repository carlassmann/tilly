import { expect, test } from "@playwright/test"
import { testIds } from "../src/shared/lib/test-ids"
import { createPerson } from "./person-helpers"
import { createNote } from "./note-helpers"

test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { width: 390, height: 844 },
})

test("a swipe starting on a Markdown heading pins a long note", async ({
	page,
}) => {
	await page.goto("/app/people")
	const { id } = await createPerson(page, { name: "Jo" })
	await createNote(page, {
		personId: id,
		content: "## Picnic plans\n\nMeet early\n\n- apples\n- oranges\n- pears",
	})
	const heading = page.getByRole("heading", { name: "Picnic plans" })
	await expect(heading).toBeVisible()
	const box = await heading.boundingBox()
	if (!box) throw Error("Missing heading")
	const cdp = await page.context().newCDPSession(page)
	for (const x of [40, 70, 120, 190, 240, 290, 330, 0])
		await cdp.send("Input.dispatchTouchEvent", {
			type: x === 40 ? "touchStart" : x ? "touchMove" : "touchEnd",
			touchPoints: x ? [{ x, y: box.y + 10 }] : [],
		})
	await expect(page.getByRole("img", { name: "Pinned" })).toBeVisible()
	await page.getByRole("button", { name: "Undo", exact: true }).click()
	await expect(page.getByRole("img", { name: "Pinned" })).toHaveCount(0)
})

test("two fingers zoom the avatar crop without zooming the page", async ({
	page,
}) => {
	await page.goto("/app/people")
	await page.getByTestId(testIds.person.newButton).first().tap()
	await page
		.locator("dialog.sheet input[type=file]")
		.setInputFiles("public/app/icons/icon-192x192.png")
	const crop = page.getByRole("dialog", { name: "Crop Avatar" })
	await expect(
		crop.getByRole("button", { name: "Crop", exact: true }),
	).toBeEnabled()
	const box = await crop.locator("canvas").boundingBox()
	if (!box) throw Error("Missing crop canvas")
	const cdp = await page.context().newCDPSession(page)
	for (const radius of [30, 40, 50, 60, 0])
		await cdp.send("Input.dispatchTouchEvent", {
			type: radius === 30 ? "touchStart" : radius ? "touchMove" : "touchEnd",
			touchPoints: radius
				? [-1, 1].map((sign, id) => ({
						id,
						x: box.x + box.width / 2 + sign * radius,
						y: box.y + box.height / 2,
					}))
				: [],
		})
	expect(Number(await crop.getByRole("slider").inputValue())).toBeGreaterThan(
		1.5,
	)
	expect(await page.evaluate(() => visualViewport?.scale)).toBe(1)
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
	await expect(page.locator("dialog[open]")).toHaveCount(0)
	await drag(".front", 195, 0)
	const sheet = page.locator("dialog.sheet")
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

test("person tools open from blank space and summary, only the avatar and name navigate", async ({
	page,
}) => {
	await page.goto("/app/people")
	const { id } = await createPerson(page, { name: "Jo", summary: "Designer" })
	await page.getByTestId(testIds.nav.peopleTab).tap()
	const row = page.getByTestId(testIds.person.listItem)
	const links = row.getByRole("link", { name: "Jo" })
	await expect(links).toHaveCount(2)
	const name = await links.last().boundingBox()
	if (!name) throw Error("Missing person name")
	await page.touchscreen.tap(name.x + name.width + 20, name.y + name.height / 2)
	await expect(row.locator(".actions")).toBeVisible()
	await expect(page).toHaveURL(/people$/)
	await row
		.locator(".actions")
		.getByRole("button", { name: "Note", exact: true })
		.tap()
	await expect(page.getByTestId(testIds.note.formContentInput)).toBeVisible()
	await page.keyboard.press("Escape")
	await expect(page.locator("dialog.sheet")).toHaveCount(0)
	await row.getByText("Designer").tap()
	await expect(row.locator(".actions")).toBeHidden()
	const time = await row.locator(".identity small").boundingBox()
	if (!time) throw Error("Missing timestamp")
	await page.touchscreen.tap(time.x + time.width / 2, time.y + time.height / 2)
	await row.getByRole("button", { name: "Collapse" }).tap()
	await expect(row.locator(".actions")).toBeHidden()
	for (const link of [links.first(), links.last()]) {
		await link.tap()
		await expect(page).toHaveURL(new RegExp(`/people/${id}$`))
		await page.goBack()
		await expect(row.locator(".actions")).toBeHidden()
	}
})

test("swipe colors follow the activation threshold before release", async ({
	page,
}) => {
	await page.goto("/app/people")
	await createPerson(page, { name: "Emma", summary: "Designer" })
	await page.getByTestId(testIds.nav.peopleTab).tap()
	const row = page.locator(".front")
	await expect(row).toBeVisible()
	const box = await row.boundingBox()
	if (!box) throw Error("Missing row")
	const client = await page.context().newCDPSession(page)
	for (const direction of [1, -1]) {
		const icon = page.locator(
			direction === 1 ? ".right-swipe svg" : ".left-swipe svg",
		)
		const idle = await icon.evaluate(node => ({
			background: getComputedStyle(node).backgroundColor,
			color: getComputedStyle(node).color,
		}))
		expect(idle.background).not.toBe(idle.color)
		const touch = (type: "touchStart" | "touchMove", distance: number) =>
			client.send("Input.dispatchTouchEvent", {
				type,
				touchPoints: [
					{
						x: box.x + box.width * (0.5 + direction * (distance - 0.3)),
						y: box.y + box.height / 2,
					},
				],
			})
		await touch("touchStart", 0)
		await touch("touchMove", 0.4)
		await expect(icon).toHaveCSS("background-color", idle.background)
		await touch("touchMove", 0.65)
		await expect(icon).toHaveCSS("background-color", idle.color)
		await expect(icon).toHaveCSS("color", "rgb(255, 255, 255)")
		await touch("touchMove", 0.35)
		await expect(icon).toHaveCSS("background-color", idle.background)
		await expect(icon).toHaveCSS("color", idle.color)
		await client.send("Input.dispatchTouchEvent", {
			type: "touchCancel",
			touchPoints: [],
		})
	}
	await expect(row).toBeVisible()
	await expect(page.locator("dialog[open]")).toHaveCount(0)
})

test("reduced motion skips the sheet transition and Escape dismisses", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" })
	await page.goto("/app/people")
	const sheet = page.locator("dialog.sheet")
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
