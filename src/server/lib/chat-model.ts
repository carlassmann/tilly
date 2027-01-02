import { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_AI_API_TOKEN } from "#server/env"
import { workersAI, type WorkersAIBinding } from "./workers-ai"

export type { WorkersAIBinding }
let binding: WorkersAIBinding | undefined

export function setWorkersAIBinding(ai: WorkersAIBinding) {
	binding = ai
}

export function getChatModel() {
	return workersAI(
		binding
			? { binding }
			: { accountId: CLOUDFLARE_ACCOUNT_ID, apiToken: CLOUDFLARE_AI_API_TOKEN },
	)
}
