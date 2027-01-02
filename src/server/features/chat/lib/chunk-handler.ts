import type { Response } from "effect/ai"
import { Schema } from "effect"
import { createPersonTool } from "#shared/tools/person-create"
import { userQuestionTool } from "#shared/tools/user-question"
import type { TillyUIMessage, ToolSet } from "#shared/tools/tools"

export function createChunkHandler() {
	let message: TillyUIMessage | undefined
	return function handleChunk(chunk: Response.StreamPart<ToolSet, "opaque">) {
		// Store each model round separately so adjacent calls replay in order.
		if (chunk.type === "finish") {
			message = undefined
			return
		}
		if (
			chunk.type !== "text-delta" &&
			chunk.type !== "tool-call" &&
			chunk.type !== "tool-result"
		)
			return
		const insertMode: "append" | "replace" = message ? "replace" : "append"
		message ??= { id: crypto.randomUUID(), role: "assistant", parts: [] }
		const parts = message.parts
		if (chunk.type === "text-delta") {
			const last = parts.at(-1)
			if (last?.type === "text") last.text += chunk.delta
			else parts.push({ type: "text", text: chunk.delta })
		} else if (chunk.type === "tool-call") {
			// Server handlers decode their inputs. Client calls have no handler
			// here, so validate before saving a confirmation to Jazz.
			const input =
				chunk.name === "createPerson"
					? Schema.decodeUnknownSync(createPersonTool.parametersSchema)(
							chunk.params,
						)
					: chunk.name === "userQuestion"
						? Schema.decodeUnknownSync(userQuestionTool.parametersSchema)(
								chunk.params,
							)
						: chunk.params
			parts.push({
				type: `tool-${chunk.name}`,
				toolName: chunk.name,
				toolCallId: chunk.id,
				input,
				state: "input-available",
			} as TillyUIMessage["parts"][number])
		} else {
			const part = parts.find(
				p => p.type !== "text" && p.toolCallId === chunk.id,
			)
			if (!part || part.type === "text" || chunk.preliminary) return
			part.state = "output-available"
			part.output = chunk.encodedResult
		}
		return { message, insertMode }
	}
}
