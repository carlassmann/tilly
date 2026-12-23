import type { LanguageModelUsage } from "ai"
import { updateUsage } from "#server/lib/chat-usage"

export { recordUsage }

async function recordUsage(
	user: { id: string; unsafeMetadata: Record<string, unknown> },
	worker: Parameters<typeof updateUsage>[1],
	usage: LanguageModelUsage,
) {
	let inputTokens = usage.inputTokens ?? 0
	let cachedTokens = usage.inputTokenDetails.cacheReadTokens ?? 0
	let outputTokens = usage.outputTokens ?? 0

	let result = await updateUsage(user, worker, {
		inputTokens,
		cachedTokens,
		outputTokens,
	})

	result.match({
		ok: () => {},
		err: e => console.error(`[Chat] Usage update failed: ${e.message}`),
	})
}
