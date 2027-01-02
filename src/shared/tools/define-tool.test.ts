import { describe, expect, test } from "bun:test"
import { Effect, Schema as S } from "effect"
import {
	defineTool,
	clientTool,
	operationSchema,
	deletedSchema,
	mutationSchema,
	type Worker,
} from "#shared/tools/define-tool"

let stubWorker = undefined as unknown as Worker

const buildEcho = () =>
	defineTool("echo", {
		description: "echo",
		input: S.Struct({ value: S.String }),
		output: S.Struct({ echoed: S.String }),
		serverOp: async (_worker, input) => ({ echoed: input.value }),
	})

describe("defineTool — server tool", () => {
	test("returns a worker-bound factory with execute", () => {
		let tool = buildEcho()
		expect(typeof tool.execute(stubWorker)).toMatchInlineSnapshot(`"function"`)
	})

	test("execute passes success through", async () => {
		let tool = buildEcho()
		let out = await Effect.runPromise(tool.execute(stubWorker)({ value: "hi" }))
		expect(out).toMatchInlineSnapshot(`
			{
			  "echoed": "hi",
			}
		`)
	})

	test("execute wraps thrown errors as { error }", async () => {
		let tool = defineTool("boom", {
			description: "boom",
			input: S.Struct({}),
			output: S.Struct({ ok: S.Boolean }),
			serverOp: async () => {
				throw new Error("kaboom")
			},
		})
		let out = await Effect.runPromise(tool.execute(stubWorker)({}))
		expect(out).toMatchInlineSnapshot(`
			{
			  "error": "kaboom",
			}
		`)
	})

	test("output schema unions error branch with success", () => {
		expect(
			S.decodeUnknownSync(buildEcho().tool.successSchema)({ error: "nope" }),
		).toMatchInlineSnapshot(`
			{
			  "error": "nope",
			}
		`)
	})
})

describe("defineTool — client tool", () => {
	test("omitting serverOp yields a tool without execute", () => {
		let tool = clientTool("client", {
			description: "client-side",
			input: S.Struct({ q: S.String }),
			output: S.Struct({ a: S.String }),
		})
		expect(tool.execution).toMatchInlineSnapshot(`"client"`)
	})

	test("cancellable adds the cancelled branch", () => {
		let tool = clientTool("ask", {
			description: "ask",
			input: S.Struct({ q: S.String }),
			output: S.Struct({ answer: S.String }),
		})
		expect(
			S.decodeUnknownSync(tool.successSchema)({
				cancelled: true,
				reason: "user closed",
			}),
		).toMatchInlineSnapshot(`
			{
			  "cancelled": true,
			  "reason": "user closed",
			}
		`)
	})

	test("non-cancellable rejects cancelled output", () => {
		expect(
			S.decodeUnknownOption(buildEcho().tool.successSchema)({
				cancelled: true,
				reason: "x",
			})._tag,
		).toMatchInlineSnapshot(`"None"`)
	})
})

describe("operationSchema / deletedSchema", () => {
	let current = S.Struct({ id: S.String, name: S.String })

	test("accept each operation shape", () => {
		let create = { operation: "create", current: { id: "1", name: "Ada" } }
		let update = { ...create, operation: "update", previous: create.current }
		let deleted = { operation: "delete", previous: create.current }
		let cases: [string, S.Top, unknown][] = [
			["operationSchema create", operationSchema(current), create],
			["operationSchema update", operationSchema(current), update],
			["deletedSchema delete", deletedSchema(current), deleted],
			["mutationSchema create", mutationSchema(current), create],
			["mutationSchema update", mutationSchema(current), update],
			["mutationSchema delete", mutationSchema(current), deleted],
		]
		let table = cases.map(
			([label, schema, value]) => `${label} -> ${S.is(schema)(value)}`,
		)
		expect(table).toMatchInlineSnapshot(`
			[
			  "operationSchema create -> true",
			  "operationSchema update -> true",
			  "deletedSchema delete -> true",
			  "mutationSchema create -> true",
			  "mutationSchema update -> true",
			  "mutationSchema delete -> true",
			]
		`)
	})
})
