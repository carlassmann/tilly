import { Effect, Schema as S } from "effect"
import { Tool } from "effect/ai"
import type { Loaded } from "jazz-tools"
import type { UserAccount } from "#shared/schema/user"

export type Worker = Loaded<typeof UserAccount>
export type Created<T> = { operation: "create"; current: T }
export type Updated<T> = { operation: "update"; current: T; previous: T }

export function createdSchema<T extends S.Top>(current: T) {
	return S.Struct({ operation: S.Literal("create"), current })
}
export function updatedSchema<T extends S.Top>(current: T) {
	return S.Struct({
		operation: S.Literal("update"),
		current,
		previous: current,
	})
}
export function deletedSchema<T extends S.Top>(previous: T) {
	return S.Struct({ operation: S.Literal("delete"), previous })
}
export function operationSchema<T extends S.Top>(current: T) {
	return S.Union([createdSchema(current), updatedSchema(current)])
}
export function mutationSchema<T extends S.Top>(current: T) {
	return S.Union([operationSchema(current), deletedSchema(current)])
}

const ToolError = S.Struct({ error: S.String })
const Cancelled = S.Struct({ cancelled: S.Literal(true), reason: S.String })
type Definition<I extends S.Top, O extends S.Top> = {
	description: string
	input: I
	output: O
}

// These calls stay pending in Jazz until the user answers on a device.
export function clientTool<
	const Name extends string,
	I extends S.Top,
	O extends S.Top,
>(name: Name, { description, input, output }: Definition<I, O>) {
	return Tool.make(name, {
		description,
		parameters: input,
		success: S.Union([ToolError, Cancelled, output]),
		execution: "client",
	})
}

export function defineTool<
	const Name extends string,
	I extends S.Top,
	O extends S.Top,
>(
	name: Name,
	{
		description,
		input,
		output,
		serverOp,
	}: Definition<I, O> & {
		serverOp: (worker: Worker, input: I["Type"]) => Promise<O["Type"]>
	},
) {
	const tool = Tool.make(name, {
		description,
		parameters: input,
		success: S.Union([ToolError, output]),
	})
	const execute = (worker: Worker) => (params: I["Type"]) =>
		Effect.tryPromise({
			try: () => serverOp(worker, params),
			catch: error => ({
				error: error instanceof Error ? error.message : String(error),
			}),
		}).pipe(Effect.catch(error => Effect.succeed(error)))
	return { tool, execute }
}
