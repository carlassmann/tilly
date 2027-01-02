import { Prompt } from "effect/ai"

import { Effect } from "effect"
import { co, type ResolveQuery } from "jazz-tools"
import { MAX_REQUEST_TOKENS } from "#server/env"
import { UserAccount } from "#shared/schema/user"
import { type MessageMetadata, type TillyUIMessage } from "#shared/tools/tools"
import { EmptyMessages, InputTooLarge } from "#server/lib/errors"
import { estimateTokenCount } from "#server/lib/chat-usage"

export { loadAndValidateMessages }

let messagesQuery = {
	root: { assistant: { stringifiedMessages: true } },
} as const satisfies ResolveQuery<typeof UserAccount>

function loadAndValidateMessages(worker: co.loaded<typeof UserAccount>) {
	return Effect.tryPromise({
		try: async () => {
			let resolved = await worker.$jazz.ensureLoaded({
				resolve: messagesQuery,
			})
			let assistant = resolved.root.assistant
			if (!assistant) {
				throw new EmptyMessages({ message: "No messages to process" })
			}

			let messages = assistant.stringifiedMessages
				.map((s: string) => JSON.parse(s) as TillyUIMessage)
				.map(addUserContext)

			if (messages.length === 0) {
				throw new EmptyMessages({ message: "No messages to process" })
			}

			let modelMessages = toModelMessages(messages)

			let overflow = Math.max(
				0,
				estimateTokenCount(modelMessages) - MAX_REQUEST_TOKENS,
			)
			if (overflow !== 0) {
				throw new InputTooLarge({
					message: `Messages size exceed limit by ${overflow}`,
					overflow,
				})
			}

			return { modelMessages, worker: resolved, assistant }
		},
		catch: error => {
			if (error instanceof EmptyMessages) return error
			if (error instanceof InputTooLarge) return error
			throw error
		},
	})
}

// A Jazz message can contain multiple rounds. Replay each completed call
// followed by its result, leaving unanswered confirmations on the device.
export function toModelMessages(messages: readonly TillyUIMessage[]) {
	const result: Prompt.Message[] = []
	for (const message of messages) {
		if (message.role === "user") {
			const text = message.parts
				.flatMap(p => (p.type === "text" ? [p.text] : []))
				.join("")
			if (text)
				result.push(
					Prompt.userMessage({ content: [Prompt.textPart({ text })] }),
				)
			continue
		}
		if (message.role !== "assistant") continue
		let content: Array<Prompt.TextPart | Prompt.ToolCallPart> = []
		let outputs: Prompt.ToolResultPart[] = []
		function flush() {
			if (content.length) result.push(Prompt.assistantMessage({ content }))
			if (outputs.length) result.push(Prompt.toolMessage({ content: outputs }))
			content = []
			outputs = []
		}
		for (const part of message.parts) {
			if (part.type === "text") {
				if (outputs.length) flush()
				content.push(Prompt.textPart({ text: part.text }))
			} else if (
				part.state === "output-available" &&
				part.type.startsWith("tool-")
			) {
				const call = {
					id: part.toolCallId,
					name: part.type.slice(5),
					providerExecuted: false,
				}
				content.push(Prompt.toolCallPart({ ...call, params: part.input }))
				outputs.push(
					Prompt.toolResultPart({
						...call,
						result: part.output,
						isFailure: false,
					}),
				)
			}
		}
		flush()
	}
	return result
}

function addUserContext(message: TillyUIMessage): TillyUIMessage {
	if (message.role !== "user") return message

	let meta = message.metadata
	if (!meta) return message

	let context = buildContextString(meta)
	if (!context) return message

	let contextPrefix = "<context>"

	if (Array.isArray(message.parts) && message.parts.length > 0) {
		let parts = message.parts.map(part => ({ ...part }))
		let firstTextIndex = parts.findIndex(part => part.type === "text")

		if (firstTextIndex === -1) {
			return {
				...message,
				parts: [{ type: "text", text: context }, ...parts],
			}
		}

		let firstTextPart = parts[firstTextIndex]
		if (firstTextPart.type === "text") {
			if (firstTextPart.text.startsWith(contextPrefix)) {
				return { ...message, parts }
			}

			parts[firstTextIndex] = {
				...firstTextPart,
				text: context + firstTextPart.text,
			}
		}

		return { ...message, parts }
	}

	return { ...message, parts: [{ type: "text", text: context }] }
}

function buildContextString(meta: MessageMetadata): string | null {
	if (typeof meta.timestamp !== "number") return null
	if (!meta.userName || !meta.timezone || !meta.locale) return null

	const local = (options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat("en-US", {
			...options,
			timeZone: meta.timezone,
		}).format(meta.timestamp)
	const weekday = local({ weekday: "long" })
	const date = local({ dateStyle: "long" })
	const time = local({ timeStyle: "short" })

	let payload = JSON.stringify({
		name: meta.userName,
		locale: meta.locale,
		timezone: meta.timezone,
		timestamp: meta.timestamp,
		localTime: { weekday, date, time },
	})

	return `<context>${payload}</context>`
}
