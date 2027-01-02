import { Effect, Stream } from "effect"
import { Chat } from "effect/ai"
import { expect, test } from "bun:test"
import { createAccount } from "#shared/tools/test-helpers"
import { createServerTools, type TillyUIMessage } from "#shared/tools/tools"
import { workersAI } from "#server/lib/workers-ai"
import { createChunkHandler } from "./chunk-handler"
import { toModelMessages } from "./load-messages"

test("Workers AI runs a Jazz tool, then pauses for a client confirmation", async () => {
	const account = await createAccount({ isCurrentActive: true })
	const requests: unknown[] = []
	const model = workersAI({
		binding: {
			async run(model, input, options) {
				requests.push({
					model,
					gateway: options.gateway,
					tools: Array.isArray(input.tools) ? input.tools.length : 0,
					messages: input.messages,
				})
				if (requests.length > 2)
					throw new Error("Expected a client confirmation")
				const first = requests.length === 1
				const call = {
					index: 0,
					id: first ? "lookup" : "confirm",
					type: "function",
					function: {
						name: first ? "listPeople" : "createPerson",
						arguments: first ? "{}" : '{"name":"Ada"}',
					},
				}
				const events = [
					{
						choices: [
							{
								index: 0,
								delta: {
									role: "assistant",
									content: first ? "Checking" : "Add Ada?",
								},
								finish_reason: null,
							},
						],
					},
					{
						choices: [
							{ index: 0, delta: { tool_calls: [call] }, finish_reason: null },
						],
					},
					{ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] },
					{
						choices: [],
						usage: {
							prompt_tokens: 12,
							completion_tokens: 3,
							total_tokens: 15,
						},
					},
				]
				return new Response(
					events
						.map(
							event =>
								`data: ${JSON.stringify({ id: "message", object: "chat.completion.chunk", model, created: 1, ...event })}\n\n`,
						)
						.join("") + "data: [DONE]\n\n",
					{ headers: { "Content-Type": "text/event-stream" } },
				)
			},
		},
	})
	const messages: TillyUIMessage[] = []
	const handle = createChunkHandler()
	const usage: number[] = []
	await Effect.runPromise(
		Effect.gen(function* () {
			const chat = yield* Chat.empty
			const toolkit = yield* createServerTools(account)
			yield* chat
				.streamText({ prompt: "Add Ada", toolkit, maxSteps: 100 })
				.pipe(
					Stream.runForEach(part =>
						Effect.sync(() => {
							if (part.type === "finish")
								usage.push(part.usage.inputTokens.total ?? 0)
							const update = handle(part)
							if (update)
								messages[
									update.insertMode === "append"
										? messages.length
										: messages.length - 1
								] = structuredClone(update.message)
						}),
					),
				)
		}).pipe(Effect.provide(model)),
	)
	expect({
		requests,
		usage,
		parts: messages.map(m => m.parts),
		replay: toModelMessages(messages).map(m => m.role),
	}).toMatchInlineSnapshot(`
		{
		  "parts": [
		    [
		      {
		        "text": "Checking",
		        "type": "text",
		      },
		      {
		        "input": {},
		        "output": {
		          "count": 0,
		          "people": [],
		          "searchQuery": null,
		        },
		        "state": "output-available",
		        "toolCallId": "lookup",
		        "toolName": "listPeople",
		        "type": "tool-listPeople",
		      },
		    ],
		    [
		      {
		        "text": "Add Ada?",
		        "type": "text",
		      },
		      {
		        "input": {
		          "name": "Ada",
		        },
		        "state": "input-available",
		        "toolCallId": "confirm",
		        "toolName": "createPerson",
		        "type": "tool-createPerson",
		      },
		    ],
		  ],
		  "replay": [
		    "assistant",
		    "tool",
		    "assistant",
		  ],
		  "requests": [
		    {
		      "gateway": {
		        "collectLog": false,
		        "id": "default",
		      },
		      "messages": [
		        {
		          "content": "Add Ada",
		          "role": "user",
		        },
		      ],
		      "model": "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
		      "tools": 14,
		    },
		    {
		      "gateway": {
		        "collectLog": false,
		        "id": "default",
		      },
		      "messages": [
		        {
		          "content": "Add Ada",
		          "role": "user",
		        },
		        {
		          "content": "Checking",
		          "role": "assistant",
		          "tool_calls": [
		            {
		              "function": {
		                "arguments": "{}",
		                "name": "listPeople",
		              },
		              "id": "lookup",
		              "type": "function",
		            },
		          ],
		        },
		        {
		          "content": "{"people":[],"count":0,"searchQuery":null}",
		          "role": "tool",
		          "tool_call_id": "lookup",
		        },
		      ],
		      "model": "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
		      "tools": 14,
		    },
		  ],
		  "usage": [
		    12,
		    12,
		  ],
		}
	`)
})

test("version-one conversations replay answered calls and omit incomplete ones", () => {
	const history: TillyUIMessage[] = [
		{
			role: "assistant",
			id: "a",
			parts: [
				{
					type: "tool-userQuestion",
					toolCallId: "q",
					state: "output-available",
					input: { question: "OK?" },
					output: { answer: true },
				},
				{ type: "text", text: "Thanks" },
				{
					type: "tool-createPerson",
					toolCallId: "pending",
					state: "input-available",
					input: { name: "Ada" },
				},
			],
		},
	]
	expect(JSON.parse(JSON.stringify(toModelMessages(history))))
		.toMatchInlineSnapshot(`
		[
		  {
		    "content": [
		      {
		        "id": "q",
		        "name": "userQuestion",
		        "options": {},
		        "params": {
		          "question": "OK?",
		        },
		        "providerExecuted": false,
		        "type": "tool-call",
		        "~effect/ai/Prompt/Part": "~effect/ai/Prompt/Part",
		      },
		    ],
		    "options": {},
		    "role": "assistant",
		    "~effect/ai/Prompt/Message": "~effect/ai/Prompt/Message",
		  },
		  {
		    "content": [
		      {
		        "id": "q",
		        "isFailure": false,
		        "name": "userQuestion",
		        "options": {},
		        "providerExecuted": false,
		        "result": {
		          "answer": true,
		        },
		        "type": "tool-result",
		        "~effect/ai/Prompt/Part": "~effect/ai/Prompt/Part",
		      },
		    ],
		    "options": {},
		    "role": "tool",
		    "~effect/ai/Prompt/Message": "~effect/ai/Prompt/Message",
		  },
		  {
		    "content": [
		      {
		        "options": {},
		        "text": "Thanks",
		        "type": "text",
		        "~effect/ai/Prompt/Part": "~effect/ai/Prompt/Part",
		      },
		    ],
		    "options": {},
		    "role": "assistant",
		    "~effect/ai/Prompt/Message": "~effect/ai/Prompt/Message",
		  },
		]
	`)
})
