import { DateTime, Effect } from "effect"
import { UsageTracking, UserAccount } from "#shared/schema/user"
import type { Prompt } from "effect/ai"
import {
	CACHED_INPUT_TOKEN_COST_PER_MILLION,
	INPUT_TOKEN_COST_PER_MILLION,
	OUTPUT_TOKEN_COST_PER_MILLION,
	WEEKLY_BUDGET,
} from "#server/env"
import { co, Group, type ResolveQuery } from "jazz-tools"
import { clerkClient } from "#server/features/auth"
import { ServerError, UsageLimitExceeded } from "#server/lib/errors"
import { getServerWorker, type UserWorker, type ServerWorker } from "./utils"

export { estimateTokenCount, checkUsageLimits, updateUsage }

function checkUsageLimits(
	user: ChatUser,
	userWorker: UserWorker,
	serverWorker: ServerWorker,
) {
	return Effect.gen(function* () {
		const tracking = yield* ensureUsageContext(user, userWorker, serverWorker)
		if ((tracking.weeklyPercentUsed ?? 0) >= 100)
			return yield* Effect.fail(
				new UsageLimitExceeded({
					message: "You've exceeded your usage limit.",
				}),
			)
	})
}
function updateUsage(
	user: ChatUser,
	worker: UserWorker,
	usage: UsageUpdatePayload,
) {
	return Effect.gen(function* () {
		const serverWorker = yield* Effect.tryPromise({
			try: getServerWorker,
			catch: () => new ServerError({ message: "Failed to init server worker" }),
		})
		const tracking = yield* ensureUsageContext(user, worker, serverWorker)
		const cost = calculateCost(
			usage.inputTokens,
			usage.outputTokens,
			usage.cachedTokens,
		)
		const percentUsed = Math.min(
			100,
			(tracking.weeklyPercentUsed ?? 0) + (cost / WEEKLY_BUDGET) * 100,
		)
		tracking.$jazz.set("weeklyPercentUsed", percentUsed)
	})
}
type ChatUser = {
	id: string
	unsafeMetadata: UserMetadata
}

type UserMetadata = {
	usageTrackingId?: string
	[key: string]: unknown
}

type UsageUpdatePayload = {
	inputTokens: number
	cachedTokens: number
	outputTokens: number
}

let usageAttachQuery = {
	profile: true,
	root: { usageTracking: true },
} satisfies ResolveQuery<typeof UserAccount>

function ensureUsageContext(
	user: ChatUser,
	userWorker: UserWorker,
	serverWorker: ServerWorker,
) {
	return Effect.tryPromise({
		try: async () => {
			const tracking = await loadUsageTrackingForUser(
				user,
				userWorker,
				serverWorker,
				getStoredUsageTrackingId(user),
			)
			const loaded = await userWorker.$jazz.ensureLoaded({
				resolve: usageAttachQuery,
			})
			if (loaded.root.usageTracking?.$jazz.id !== tracking.$jazz.id)
				loaded.root.$jazz.set("usageTracking", tracking)
			return tracking
		},
		catch: () => new ServerError({ message: "Could not load usage tracking" }),
	})
}
async function loadUsageTrackingForUser(
	user: ChatUser,
	userWorker: UserWorker,
	serverWorker: ServerWorker,
	existingUsageId?: string,
): Promise<co.loaded<typeof UsageTracking>> {
	if (existingUsageId) {
		const existing = await UsageTracking.load(existingUsageId, {
			loadAs: serverWorker,
		})
		if (existing.$isLoaded && existing.userId === user.id) {
			synchronizeUsageTracking(existing)
			return existing
		}
	}

	let nextResetDate = createWeeklyResetDate()

	console.log(
		`[Usage] ${user.id} | Creating usage tracking | Weekly budget ${WEEKLY_BUDGET} | Reset ${nextResetDate.toISOString()}`,
	)

	let usageTrackingGroup = Group.create({ owner: serverWorker })
	usageTrackingGroup.addMember(userWorker, "reader")

	let usageTracking = UsageTracking.create(
		{
			version: 5,
			userId: user.id,
			weeklyPercentUsed: 0,
			resetDate: nextResetDate,
		},
		{ owner: usageTrackingGroup },
	)

	const unsafeMetadata = {
		...user.unsafeMetadata,
		usageTrackingId: usageTracking.$jazz.id,
	}
	await clerkClient.users.updateUserMetadata(user.id, { unsafeMetadata })
	user.unsafeMetadata = unsafeMetadata
	return usageTracking
}

function getStoredUsageTrackingId(user: ChatUser): string | undefined {
	let storedValue = user.unsafeMetadata.usageTrackingId
	return typeof storedValue === "string" ? storedValue : undefined
}

function synchronizeUsageTracking(
	usageTracking: co.loaded<typeof UsageTracking>,
): void {
	let currentResetDate = usageTracking.resetDate

	if (currentResetDate.getTime() >= Date.now()) {
		return
	}

	let nextResetDate = advanceWeeklyReset(currentResetDate)

	console.log(
		`[Usage] ${usageTracking.userId} | Reset usage for new period | Next reset ${nextResetDate.toISOString()}`,
	)

	usageTracking.$jazz.set("weeklyPercentUsed", 0)
	usageTracking.$jazz.set("resetDate", nextResetDate)
}

function calculateCost(
	inputTokens: number,
	outputTokens: number,
	cachedInputTokens: number,
): number {
	let cachedTokens = cachedInputTokens
	let nonCachedTokens = inputTokens - cachedTokens

	let cachedInputCost =
		(cachedTokens / 1_000_000) * CACHED_INPUT_TOKEN_COST_PER_MILLION
	let nonCachedCost =
		(nonCachedTokens / 1_000_000) * INPUT_TOKEN_COST_PER_MILLION
	let outputCost = (outputTokens / 1_000_000) * OUTPUT_TOKEN_COST_PER_MILLION

	return cachedInputCost + nonCachedCost + outputCost
}

function estimateTokenCount(messages: readonly Prompt.Message[]): number {
	let totalChars = 0

	for (let message of messages) {
		let messageChars = 0

		if (typeof message.content === "string") {
			messageChars += message.content.length
		} else if (Array.isArray(message.content)) {
			for (let part of message.content) {
				if (part.type === "text") {
					messageChars += part.text.length
				} else if (part.type === "tool-call" || part.type === "tool-result") {
					messageChars += part.name.length + JSON.stringify(part).length
				}
			}
		}

		messageChars += message.role.length

		totalChars += messageChars
	}

	return Math.ceil(totalChars / 4)
}

function createWeeklyResetDate(): Date {
	return DateTime.toDateUtc(
		DateTime.add(DateTime.makeUnsafe(new Date()), { weeks: 1 }),
	)
}

function advanceWeeklyReset(previousReset: Date): Date {
	let nextReset = new Date(previousReset)

	do {
		nextReset = DateTime.toDateUtc(
			DateTime.add(DateTime.makeUnsafe(nextReset), { weeks: 1 }),
		)
	} while (nextReset.getTime() < Date.now())

	return nextReset
}
