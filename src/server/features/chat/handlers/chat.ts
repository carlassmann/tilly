import { Effect } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { PUBLIC_ENABLE_PAYWALL } from "#shared/public-env"
import { clerkClient, hasPlus } from "#server/features/auth"
import { failure } from "#server/lib/http"
import { runWithRequestWorkerTask } from "#server/lib/request-workers"
import { processChatMessage } from "../operations/process-chat-message"

const unauthorized = HttpServerResponse.jsonUnsafe(
	{ error: "Authentication required", code: "unauthorized" },
	{ status: 401 },
)
export const chatRoutes = HttpRouter.addAll([
	HttpRouter.route("POST", "/api/chat", request =>
		Effect.gen(function* () {
			const start = performance.now()
			const raw = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie)
			const state = yield* Effect.promise(() =>
				clerkClient.authenticateRequest(raw),
			)
			const id = state.toAuth()?.userId
			if (!id) return unauthorized
			const user = yield* Effect.tryPromise(() =>
				clerkClient.users.getUser(id),
			).pipe(Effect.mapError(() => unauthorized))
			if (PUBLIC_ENABLE_PAYWALL && !(yield* hasPlus(user)))
				return HttpServerResponse.jsonUnsafe(
					{ error: "Plus subscription required", code: "plus-required" },
					{ status: 403 },
				)
			const { generate } = yield* processChatMessage(user, start).pipe(
				Effect.mapError(failure),
			)
			const encoder = new TextEncoder()
			let cancelled = false
			const body = new ReadableStream({
				cancel() {
					cancelled = true
				},
				start(controller) {
					controller.enqueue(encoder.encode("data: generation-started\n\n"))
					return runWithRequestWorkerTask(generate).then(() => {
						if (cancelled) return
						controller.enqueue(encoder.encode("data: generation-finished\n\n"))
						controller.close()
					})
				},
			})
			return HttpServerResponse.fromWeb(
				new Response(body, {
					headers: {
						"Content-Type": "text/event-stream",
						"Cache-Control": "no-cache",
					},
				}),
				{ raw: true },
			)
		}).pipe(Effect.catch(Effect.succeed)),
	),
])
