import { updateUsage } from "#server/lib/chat-usage"
import { Effect } from "effect"

export { recordUsage }

async function recordUsage(
	user: { id: string; unsafeMetadata: Record<string, unknown> },
	worker: Parameters<typeof updateUsage>[1],
	usage: Parameters<typeof updateUsage>[2],
) {
	await Effect.runPromise(
		updateUsage(user, worker, usage).pipe(
			Effect.catch(e =>
				Effect.logError(`[Chat] Usage update failed: ${e.message}`),
			),
		),
	)
}
