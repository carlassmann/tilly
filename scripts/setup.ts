#!/usr/bin/env bun

import { BunRuntime, BunServices } from "@effect/platform-bun"
import {
	Console,
	Effect,
	FileSystem,
	Redacted,
	Schema,
	Stream,
	Terminal,
} from "effect"
import { Command, Prompt } from "effect/cli"
import { ChildProcess } from "effect/process"
import { randomBytes } from "node:crypto"
import { generateVAPIDKeys } from "web-push"

function required(input: string): Effect.Effect<string, string> {
	const value = input.trim()
	return value && !/[\r\n]/.test(value)
		? Effect.succeed(value)
		: Effect.fail("Enter a value on one line.")
}

const credentials = Schema.fromJsonString(
	Schema.Struct({
		accountID: Schema.NonEmptyString,
		agentSecret: Schema.NonEmptyString,
	}),
)

const createWorker = Effect.gen(function* () {
	const child = yield* ChildProcess.make(
		"bunx",
		[
			"jazz-run",
			"account",
			"create",
			"--name",
			"Tilly Worker",
			"--peer",
			"ws://localhost:4200",
			"--json",
		],
		{ stderr: "ignore" },
	)
	const output = yield* Stream.mkString(Stream.decodeText(child.stdout))
	if ((yield* child.exitCode) !== 0)
		return yield* Effect.fail("Jazz account creation failed")
	return yield* Schema.decodeEffect(credentials)(output)
}).pipe(
	Effect.scoped,
	// A parse failure may contain the worker secret. Never print the raw output.
	Effect.mapError(
		() =>
			new Error(
				"Could not create a Jazz worker. Start the local sync server with bunx jazz-run sync.",
			),
	),
)

const setup = Command.make("setup", {}, () =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		yield* Console.log("Tilly development setup")
		const exists = yield* fs.exists(".env")
		if (
			exists &&
			!(yield* Prompt.Confirm({
				message: ".env already exists. Overwrite?",
				initial: false,
			}))
		) {
			return yield* Console.log("Setup cancelled")
		}

		yield* Console.log(
			"Copy both API keys and the Account Portal URL from https://dashboard.clerk.com.",
		)
		const publishable = yield* Prompt.String({
			message: "PUBLIC_CLERK_PUBLISHABLE_KEY",
			validate: required,
		})
		const secret = yield* Prompt.Password({
			message: "CLERK_SECRET_KEY",
			validate: required,
		})
		const accounts = yield* Prompt.String({
			message: "PUBLIC_CLERK_ACCOUNTS_URL",
			validate: input =>
				required(input).pipe(
					Effect.filterOrFail(
						value =>
							URL.canParse(value) && new URL(value).protocol === "https:",
						() => "Enter an HTTPS URL.",
					),
				),
		})

		yield* Console.log(
			"For local chat, copy your account ID and create a token with Workers AI: Read at https://dash.cloudflare.com.",
		)
		const account = yield* Prompt.String({
			message: "CLOUDFLARE_ACCOUNT_ID",
			validate: required,
		})
		const token = yield* Prompt.Password({
			message: "CLOUDFLARE_AI_API_TOKEN",
			validate: required,
		})
		const budget = yield* Prompt.Number({
			message: "Weekly AI budget per user in dollars",
			min: 0,
			default: 1,
		})

		// Finish the prompts before creating an account or changing the filesystem.
		const { vapid, cronSecret } = yield* Effect.try({
			try: () => ({
				vapid: generateVAPIDKeys(),
				cronSecret: randomBytes(32).toString("hex"),
			}),
			catch: () => new Error("Could not generate VAPID keys and cron secret."),
		})
		const worker = yield* createWorker
		const env = `# AI chat assistant
CLOUDFLARE_ACCOUNT_ID=${account}
CLOUDFLARE_AI_API_TOKEN=${Redacted.value(token)}

# Authentication
CLERK_SECRET_KEY=${Redacted.value(secret)}
PUBLIC_CLERK_PUBLISHABLE_KEY=${publishable}
PUBLIC_CLERK_ACCOUNTS_URL=${accounts}

# Real-time sync
PUBLIC_JAZZ_SYNC_SERVER=ws://localhost:4200
PUBLIC_JAZZ_WORKER_ACCOUNT=${worker.accountID}
JAZZ_WORKER_SECRET=${worker.agentSecret}

# Push notifications
PUBLIC_VAPID_KEY=${vapid.publicKey}
VAPID_PRIVATE_KEY=${vapid.privateKey}
CRON_SECRET=${cronSecret}

# AI usage limits
WEEKLY_BUDGET=${budget.toFixed(2)}
INPUT_TOKEN_COST_PER_MILLION=0.30
CACHED_INPUT_TOKEN_COST_PER_MILLION=0.006
OUTPUT_TOKEN_COST_PER_MILLION=1.20
MAX_REQUEST_TOKENS=32000

# Paywall (false = all users get Plus features, useful for self-hosting)
PUBLIC_ENABLE_PAYWALL=false

# Analytics (optional, leave empty to disable)
PUBLIC_PLAUSIBLE_DOMAIN=
`
		const temp = yield* fs.makeTempFileScoped({
			directory: ".",
			prefix: ".env.",
		})
		yield* fs.chmod(temp, 0o600)
		yield* fs.writeFileString(temp, env)
		if (exists) yield* fs.rename(temp, ".env")
		else yield* fs.link(temp, ".env")
		yield* Console.log(
			"Created .env. Keep the Jazz sync server running and start Vite with bun run dev.",
		)
	}).pipe(
		Effect.scoped,
		Effect.catchIf(Terminal.isQuitError, () => Console.log("Setup cancelled")),
	),
)

BunRuntime.runMain(
	setup.pipe(
		Command.withDescription(
			"Configure local credentials and create a Jazz worker for Tilly.",
		),
		Command.run({ version: "1.0.0" }),
		Effect.provide(BunServices.layer),
	),
)
