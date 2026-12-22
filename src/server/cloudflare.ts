import "jazz-tools/load-edge-wasm"
import { handle } from "@astrojs/cloudflare/handler"
import { CRON_SECRET } from "astro:env/server"
import { cronDeliveryApp } from "./features/push"
import { runWithRequestWorkers } from "./lib/request-workers"
import { setWorkersAIBinding, type WorkersAIBinding } from "./lib/chat-model"

type Environment = {
	AI: WorkersAIBinding
	ASSETS: { fetch: (url: string) => Promise<Response> }
}

type WorkerContext = { waitUntil: (task: Promise<unknown>) => void }

export default {
	async fetch(
		request: Request,
		environment: Environment,
		context: WorkerContext,
	): Promise<Response> {
		setWorkersAIBinding(environment.AI)
		let url = new URL(request.url)
		if (url.hostname === "tilly.social") {
			url.hostname = "www.tilly.social"
			return Response.redirect(url, 307)
		}
		if (url.pathname === "/app" || url.pathname.startsWith("/app/")) {
			// Serve real files such as the manifest and icons; fall back to the SPA shell
			if (url.pathname !== "/app") {
				let asset = await environment.ASSETS.fetch(url.href)
				if (asset.status !== 404) return asset
			}
			url.pathname = "/app/"
			return environment.ASSETS.fetch(url.href)
		}
		if (
			url.pathname.startsWith("/plausible/") ||
			url.pathname === "/api/event"
		) {
			let originalHost = url.host
			url.host = "plausible.io"
			url.protocol = "https:"
			url.pathname = url.pathname.replace(/^\/plausible\//, "/")
			let forwarded = new Request(url, {
				method: request.method,
				headers: Object.fromEntries(request.headers),
				body:
					request.method === "GET" || request.method === "HEAD"
						? undefined
						: await request.arrayBuffer(),
			})
			forwarded.headers.delete("cookie")
			forwarded.headers.delete("authorization")
			forwarded.headers.delete("host")
			forwarded.headers.delete("X-Forwarded-For")
			forwarded.headers.set("X-Forwarded-Host", originalHost)
			let clientAddress = request.headers.get("CF-Connecting-IP")
			if (clientAddress) forwarded.headers.set("X-Forwarded-For", clientAddress)
			return globalThis.fetch(new Request(forwarded, { redirect: "manual" }))
		}
		return runWithRequestWorkers(
			() => handle(request, environment, context),
			task => context.waitUntil(task),
		)
	},
	async scheduled() {
		let response = await runWithRequestWorkers(async () =>
			cronDeliveryApp.request("https://tilly.social/deliver-notifications", {
				headers: { authorization: `Bearer ${CRON_SECRET}` },
			}),
		)
		await response.text()
		if (!response.ok)
			throw new Error(`Notification job failed: ${response.status}`)
	},
}
