import { expect, test, vi } from "vitest"

vi.mock("workbox-core", () => ({ setCacheNameDetails: vi.fn() }))
vi.mock("workbox-precaching", () => ({
	cleanupOutdatedCaches: vi.fn(),
	createHandlerBoundToURL: vi.fn(),
	precacheAndRoute: vi.fn(),
}))
vi.mock("workbox-routing", () => ({
	registerRoute: vi.fn(),
	NavigationRoute: class {},
}))

test("push notifications shown by the service worker", async () => {
	let testPush = { title: "Test", url: "/app/settings", isTest: true }
	let assistantPush = { title: "Tilly is done", url: "/app/assistant" }
	let reminderPush = {
		titleOne: "{count} reminder",
		titleMany: "{count} reminders",
		url: "/app/reminders",
	}
	let cases = [
		{ push: testPush, due: 0, openPage: "/app/settings" },
		{ push: assistantPush, due: 0, openPage: "none" },
		{ push: assistantPush, due: 0, openPage: "/app/assistant" },
		{ push: assistantPush, due: 0, openPage: "none", userId: "other" },
		{ push: reminderPush, due: 0, openPage: "none" },
		{ push: reminderPush, due: 2, openPage: "none" },
		{ push: reminderPush, due: 2, openPage: "/app/reminders" },
	]

	let table: string[] = []
	for (let { push, due, openPage, userId = "me" } of cases) {
		let shown = await receivePush({ ...push, body: "", userId }, due, openPage)
		table.push(
			`${push.url} | to ${userId} | due ${due} | open ${openPage} -> ${shown.join(", ") || "hidden"}`,
		)
	}

	expect(table).toMatchInlineSnapshot(`
		[
		  "/app/settings | to me | due 0 | open /app/settings -> Test",
		  "/app/assistant | to me | due 0 | open none -> Tilly is done",
		  "/app/assistant | to me | due 0 | open /app/assistant -> hidden",
		  "/app/assistant | to other | due 0 | open none -> hidden",
		  "/app/reminders | to me | due 0 | open none -> hidden",
		  "/app/reminders | to me | due 2 | open none -> 2 reminders",
		  "/app/reminders | to me | due 2 | open /app/reminders -> hidden",
		]
	`)
})

async function receivePush(payload: object, due: number, openPage: string) {
	let shown: string[] = []
	let listeners = new Map<string, (event: unknown) => void>()
	let reminders = Array.from({ length: due }, (_, index) => ({
		id: String(index),
		dueAtDate: "2025-01-15",
	}))
	let cached = JSON.stringify({ me: { reminders, todayStr: "2025-01-15" } })
	let openClient = { focused: true, focus: () => undefined, url: openPage }

	vi.stubGlobal("caches", {
		open: async () => ({ match: async () => new Response(cached) }),
	})
	vi.stubGlobal("self", {
		addEventListener: (type: string, listener: (event: unknown) => void) =>
			listeners.set(type, listener),
		clients: { matchAll: async () => [openClient] },
		registration: {
			showNotification: async (title: string) => shown.push(title),
		},
	})

	vi.resetModules()
	await import("./sw")

	let handled: Promise<unknown> = Promise.resolve()
	listeners.get("push")?.({
		data: { json: () => payload },
		waitUntil: (task: Promise<unknown>) => (handled = task),
	})
	await handled
	vi.unstubAllGlobals()
	return shown
}
