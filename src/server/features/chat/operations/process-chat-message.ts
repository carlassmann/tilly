import { createServerTools } from "#shared/tools/tools"
import { Chat, Prompt } from "effect/ai"
import { checkUsageLimits } from "#server/lib/chat-usage"
import { getChatModel } from "#server/lib/chat-model"
import { loadAndValidateMessages } from "../lib/load-messages"
import { getUserWorker, getServerWorker } from "#server/lib/utils"
import {
	type UsageLimitExceeded,
	type InputTooLarge,
	type ServerError,
} from "#server/lib/errors"
import { Effect, Stream } from "effect"
import type { User } from "@clerk/backend"
import { initWorkerSafe } from "../lib/init-worker-safe"
import { makeStaticSystemPrompt } from "../lib/system-prompt"
import { createChunkHandler } from "../lib/chunk-handler"
import { persistChunkUpdate } from "../lib/persist-chunk"
import { prepareAbortController } from "../lib/abort-controller"
import {
	resetAssistantState,
	clearAssistantState,
	setGenerationError,
} from "../lib/assistant-state"
import { recordUsage } from "../lib/record-usage"
import { sendCompletionNotification } from "../lib/completion-notification"
import { logStep } from "../lib/logger"
import type { WorkerTimeout, EmptyMessages } from "#server/lib/errors"

export { processChatMessage }
export type { ProcessError }

type ProcessError =
	| WorkerTimeout
	| UsageLimitExceeded
	| EmptyMessages
	| InputTooLarge
	| ServerError

function processChatMessage(
	user: User,
	requestStartTime: number,
): Effect.Effect<{ generate: () => Promise<void> }, ProcessError> {
	let logger = (s: string) => logStep(s, { requestStartTime, userId: user.id })

	return Effect.gen(function* () {
		let userWorker = yield* initWorkerSafe(getUserWorker(user))
		let serverWorker = yield* initWorkerSafe(getServerWorker)
		yield* checkUsageLimits(user, userWorker, serverWorker)
		let { modelMessages, worker, assistant } =
			yield* loadAndValidateMessages(userWorker)

		logger("Messages loaded and usage limits checked")
		return {
			generate: async () => {
				let handleChunk = createChunkHandler()
				let { abortController, unsubscribe } = prepareAbortController(
					assistant,
					logger,
				)

				resetAssistantState(assistant)
				logger("Starting generation")

				try {
					const usage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0 }
					const generate = Effect.gen(function* () {
						const chat = yield* Chat.empty
						const toolkit = yield* createServerTools(worker)
						const prompt = Prompt.fromMessages([
							Prompt.systemMessage({ content: makeStaticSystemPrompt() }),
							...modelMessages,
						])
						yield* chat.streamText({ prompt, toolkit, maxSteps: 100 }).pipe(
							Stream.runForEach(chunk => {
								if (chunk.type === "error") return Effect.fail(chunk.error)
								if (chunk.type === "finish") {
									usage.inputTokens += chunk.usage.inputTokens.total ?? 0
									usage.cachedTokens += chunk.usage.inputTokens.cacheRead ?? 0
									usage.outputTokens += chunk.usage.outputTokens.total ?? 0
								}
								const update = handleChunk(chunk)
								if (update) persistChunkUpdate(assistant, update)
								return Effect.void
							}),
						)
					})
					await Effect.runPromise(
						generate.pipe(Effect.provide(getChatModel())),
						{ signal: abortController.signal },
					)
					await recordUsage(user, worker, usage)
					await sendCompletionNotification(user, worker, logger)
					clearAssistantState(assistant)
				} catch (error) {
					if (abortController.signal.aborted) clearAssistantState(assistant)
					else setGenerationError(assistant, error)
				} finally {
					unsubscribe()
					if (assistant.submittedAt) clearAssistantState(assistant)
					await userWorker.$jazz.waitForAllCoValuesSync()
				}
			},
		}
	})
}
