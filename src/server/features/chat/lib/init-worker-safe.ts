import { Effect } from "effect"
import { WorkerTimeoutError } from "#server/lib/utils"
import { WorkerTimeout } from "#server/lib/errors"

export { initWorkerSafe }

function initWorkerSafe<T>(factory: () => Promise<T>) {
	return Effect.tryPromise({
		try: factory,
		catch: error => {
			if (error instanceof WorkerTimeoutError)
				return new WorkerTimeout({ message: error.message })
			throw error
		},
	})
}
