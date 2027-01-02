import { Effect } from "effect"

export { processAllUsers, removeStaleRefs }

type UserResult = { userId: string; success: boolean } | undefined

type RefLike = {
	userId: string
	notificationSettings: { $isLoaded: boolean } | undefined
}

function processAllUsers<R extends RefLike>(
	refs: Record<string, R | undefined>,
	isStale: (ref: R) => boolean,
	callback: (ref: R, currentUtc: Date) => Effect.Effect<UserResult>,
) {
	return Effect.gen(function* () {
		const currentUtc = new Date()
		const staleRefKeys: string[] = []
		const active: R[] = []
		for (const [id, ref] of Object.entries(refs)) {
			if (!ref?.notificationSettings?.$isLoaded) continue
			if (isStale(ref)) staleRefKeys.push(id)
			else active.push(ref)
		}
		const deliveries = yield* Effect.forEach(
			active,
			ref =>
				callback(ref, currentUtc).pipe(
					Effect.catchCause(cause =>
						Effect.logError(
							"Notification delivery failed",
							ref.userId,
							cause,
						).pipe(Effect.as(undefined)),
					),
				),
			{ concurrency: 50 },
		)
		return { results: deliveries.filter(r => r !== undefined), staleRefKeys }
	})
}
function removeStaleRefs(
	refs: { $jazz: { delete(key: string): void } },
	staleRefKeys: string[],
) {
	for (let key of staleRefKeys) {
		refs.$jazz.delete(key)
	}
}
