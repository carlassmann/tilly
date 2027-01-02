import { HttpServerResponse } from "effect/http"
import { errorToStatus } from "./errors"

export function failure(e: Parameters<typeof errorToStatus>[0]) {
	return HttpServerResponse.jsonUnsafe(
		{ error: e.message, code: e._tag },
		{ status: errorToStatus(e) },
	)
}
