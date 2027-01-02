import { OpenAiClient, OpenAiLanguageModel } from "@effect/ai-openai-compat"
import { Layer, Redacted } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

const model = "@cf/deepseek-ai/deepseek-v4.1-flash-1017"

export interface WorkersAIBinding {
	run(
		model: string,
		input: Record<string, unknown>,
		options: {
			returnRawResponse: true
			openaiEndpoint: string
			gateway: { id: string; collectLog: false }
			signal: AbortSignal
		},
	): Promise<Response>
}

// Use the chat completions protocol on both transports. Worker requests stay
// on the binding; only the local server and translation script need a token.
export function workersAI(
	config:
		{ binding: WorkersAIBinding } | { accountId?: string; apiToken?: string },
) {
	const languageModel = OpenAiLanguageModel.layer({
		model,
		config: { strictJsonSchema: false },
	})
	if ("binding" in config) {
		const run: typeof fetch = async (url, init) => {
			const request = new Request(url, init)
			const { model: requestedModel, ...input } = await request.json()
			if (requestedModel !== model)
				throw new Error("Unexpected Workers AI model")
			return config.binding.run(model, input, {
				openaiEndpoint: "/v1/chat/completions",
				returnRawResponse: true,
				gateway: { id: "default", collectLog: false },
				signal: request.signal,
			})
		}
		return languageModel.pipe(
			Layer.provide(
				OpenAiClient.layer({ apiUrl: "https://workers-binding.ai/v1" }),
			),
			Layer.provide(FetchHttpClient.layer),
			Layer.provide(Layer.succeed(FetchHttpClient.Fetch, run)),
		)
	}
	if (!config.accountId || !config.apiToken)
		throw new Error(
			"Workers AI requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_API_TOKEN outside Cloudflare Workers",
		)
	return languageModel.pipe(
		Layer.provide(
			OpenAiClient.layer({
				apiUrl: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}/ai/v1`,
				apiKey: Redacted.make(config.apiToken),
				transformClient: HttpClient.mapRequest(
					HttpClientRequest.setHeaders({
						"cf-aig-collect-log": "false",
						"cf-aig-gateway-id": "default",
					}),
				),
			}),
		),
		Layer.provide(FetchHttpClient.layer),
	)
}
