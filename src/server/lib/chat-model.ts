import { createAI, type AISettings } from "agents/models/ai-sdk"
import {
	CLOUDFLARE_ACCOUNT_ID,
	CLOUDFLARE_AI_API_TOKEN,
} from "astro:env/server"

export { getChatModel, setWorkersAIBinding }
export type { WorkersAIBinding }

type WorkersAIBinding = Extract<AISettings, { binding: unknown }>["binding"]

let CHAT_MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1017" as const

// Requests pass through the account's default AI Gateway, which would otherwise
// store users' chats in its logs
let gatewaySettings = { collectLog: false }

let workersAIBinding: WorkersAIBinding | undefined

function setWorkersAIBinding(binding: WorkersAIBinding) {
	workersAIBinding = binding
}

// On Cloudflare the Worker passes its AI binding; elsewhere (local dev, Node) we call the REST API
function getChatModel() {
	if (workersAIBinding)
		return createAI({ ...gatewaySettings, binding: workersAIBinding })(
			CHAT_MODEL,
		)
	if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_AI_API_TOKEN)
		throw new Error(
			"Workers AI is not configured: set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_API_TOKEN outside Cloudflare Workers",
		)
	return createAI({
		...gatewaySettings,
		accountId: CLOUDFLARE_ACCOUNT_ID,
		apiToken: CLOUDFLARE_AI_API_TOKEN,
	})(CHAT_MODEL)
}
