import { beforeEach, describe, expect, test, vi } from "bun:test"
import { CRON_SECRET } from "#server/env"
import { HttpRouter } from "effect/http"
import { createJazzTestAccount, setupJazzTestSync } from "jazz-tools/testing"
import { ServerAccount } from "#shared/schema/server"
import { pushRoutes } from "./push"

let workerHolder = vi.hoisted(() => ({ worker: null as unknown }))

vi.mock("#server/lib/utils", async importOriginal => ({
	...(await importOriginal<typeof import("#server/lib/utils")>()),
	getServerWorker: vi.fn(async () => workerHolder.worker),
}))

vi.mock("../operations/deliver-notifications", async () => {
	let { Effect } = await import("effect")
	return {
		deliverNotifications: vi.fn(() =>
			Effect.succeed({ message: "ok", results: [] }),
		),
	}
})

// The HTTP cron endpoint accepts a bearer secret. Device routes require Jazz.
describe("push route composition", () => {
	let router = HttpRouter.toWebHandler(pushRoutes, { disableLogger: true })
	let app = {
		request: (path: string, init: RequestInit) =>
			router.handler(new Request(`https://tilly.social/api${path}`, init)),
	}

	beforeEach(async () => {
		await setupJazzTestSync()
		workerHolder.worker = await createJazzTestAccount({
			AccountSchema: ServerAccount,
		})
	})

	test("cron delivery accepts the bearer secret without Jazz auth", async () => {
		let res = await app.request("/push/deliver-notifications", {
			headers: { Authorization: `Bearer ${CRON_SECRET}` },
		})

		expect(await describeResponse(res)).toMatchInlineSnapshot(
			`"200 {"message":"ok","results":[]}"`,
		)
	})

	test("cron delivery rejects a wrong bearer secret", async () => {
		let res = await app.request("/push/deliver-notifications", {
			headers: { Authorization: "Bearer wrong-secret" },
		})

		// Not the Jazz auth middleware's "Authentication required" denial
		expect(await describeResponse(res)).toMatchInlineSnapshot(
			`"401 Unauthorized"`,
		)
	})

	test("test notification still requires Jazz auth", async () => {
		let res = await app.request("/push/send-test-notification", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ endpoint: "https://example.com" }),
		})

		expect(await describeResponse(res)).toMatchInlineSnapshot(
			`"401 {"error":"Authentication required","code":"unauthorized"}"`,
		)
	})

	test("register still requires Jazz auth", async () => {
		let res = await app.request("/push/register", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ notificationSettingsId: "abc123" }),
		})

		expect(await describeResponse(res)).toMatchInlineSnapshot(
			`"401 {"error":"Authentication required","code":"unauthorized"}"`,
		)
	})
})

async function describeResponse(res: Response) {
	return `${res.status} ${await res.text()}`
}
