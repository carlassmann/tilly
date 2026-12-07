import { createWorkersAI, type WorkersAISettings } from "workers-ai-provider"
import {
	CLOUDFLARE_ACCOUNT_ID,
	CLOUDFLARE_AI_API_TOKEN,
} from "astro:env/server"

export { getChatModel, setWorkersAIBinding }
export type { WorkersAIBinding }

type WorkersAIBinding = Extract<
	WorkersAISettings,
	{ binding: unknown }
>["binding"]

let CHAT_MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1017"

let workersAIBinding: WorkersAIBinding | undefined

function setWorkersAIBinding(binding: WorkersAIBinding) {
	workersAIBinding = binding
}

// On Cloudflare the Worker passes its AI binding; elsewhere (local dev, Node) we call the REST API
function getChatModel() {
	if (workersAIBinding)
		return createWorkersAI({ binding: workersAIBinding })(CHAT_MODEL)
	if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_AI_API_TOKEN)
		throw new Error(
			"Workers AI is not configured: set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_API_TOKEN outside Cloudflare Workers",
		)
	return createWorkersAI({
		accountId: CLOUDFLARE_ACCOUNT_ID,
		apiKey: CLOUDFLARE_AI_API_TOKEN,
	})(CHAT_MODEL)
}
