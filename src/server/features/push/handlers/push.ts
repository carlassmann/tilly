import { timingSafeEqual } from "node:crypto"
import { Buffer } from "node:buffer"
import { CRON_SECRET } from "#server/env"
import { Effect, Schema } from "effect"
import {
	HttpRouter,
	HttpServerRequest,
	HttpServerResponse as Response,
} from "effect/http"
import { authenticateRequest } from "jazz-tools"
import { getServerWorker, WorkerTimeoutError } from "#server/lib/utils"
import { failure } from "#server/lib/http"
import { Registration, TestNotification } from "#shared/push"
import { deliverNotifications } from "../operations/deliver-notifications"
import { registerNotificationSettingsWithServer } from "../operations/register-settings"
import { sendTestNotification } from "../operations/send-test-notification"

const worker = Effect.tryPromise(getServerWorker).pipe(
	Effect.mapError(e =>
		e.cause instanceof WorkerTimeoutError
			? Response.jsonUnsafe(
					{ error: e.cause.message, code: "worker-timeout" },
					{ status: 504 },
				)
			: Response.empty({ status: 500 }),
	),
)

export const deliver = Effect.gen(function* () {
	const account = yield* worker
	const result = yield* deliverNotifications(account).pipe(
		Effect.mapError(failure),
	)
	return Response.jsonUnsafe(result)
}).pipe(Effect.catch(Effect.succeed))

const push = Effect.fn("Push.request")(function* (
	request: HttpServerRequest.HttpServerRequest,
	action: "register" | "test",
) {
	const account = yield* worker
	const raw = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie)
	const auth = yield* Effect.promise(() =>
		authenticateRequest(raw, { loadAs: account }),
	)
	if (auth.error || !auth.account)
		return Response.jsonUnsafe(
			{ error: "Authentication required", code: "unauthorized" },
			{ status: 401 },
		)
	const id = auth.account.$jazz.id
	const badRequest = () => Response.empty({ status: 400 })
	const body = yield* request.json.pipe(Effect.mapError(badRequest))
	if (action === "register") {
		const { notificationSettingsId } = yield* Schema.decodeUnknownEffect(
			Registration,
		)(body).pipe(Effect.mapError(badRequest))
		yield* registerNotificationSettingsWithServer(
			account,
			notificationSettingsId,
			id,
		).pipe(Effect.mapError(failure))
		return Response.jsonUnsafe({ message: "Registered successfully" })
	}
	const { endpoint } = yield* Schema.decodeUnknownEffect(TestNotification)(
		body,
	).pipe(Effect.mapError(badRequest))
	yield* sendTestNotification(account, id, endpoint).pipe(
		Effect.mapError(failure),
	)
	return Response.jsonUnsafe({ message: "Test notification sent" })
})

export const pushRoutes = HttpRouter.addAll([
	HttpRouter.route("POST", "/api/push/register", request =>
		push(request, "register").pipe(Effect.catch(Effect.succeed)),
	),
	HttpRouter.route("POST", "/api/push/send-test-notification", request =>
		push(request, "test").pipe(Effect.catch(Effect.succeed)),
	),
	HttpRouter.route("GET", "/api/push/deliver-notifications", request => {
		const expected = Buffer.from(`Bearer ${CRON_SECRET}`)
		const actual = Buffer.from(request.headers.authorization ?? "")
		return CRON_SECRET &&
			actual.length === expected.length &&
			timingSafeEqual(expected, actual)
			? deliver
			: Effect.succeed(Response.text("Unauthorized", { status: 401 }))
	}),
])
