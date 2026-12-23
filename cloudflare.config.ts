import { bindings, defineConfig, triggers } from "cf/config"

export default defineConfig({
	accountId: "568edba45e81a5b744aecae456748db4",
	worker: {
		name: "tilly-migration",
		entrypoint: "./src/server/cloudflare.ts",
		compatibilityDate: "2026-11-25",
		compatibilityFlags: ["nodejs_compat"],
		workersDev: true,
		previewUrls: false,
		domains: ["tilly.social", "www.tilly.social", "migration.tilly.social"],
		triggers: [triggers.scheduled({ schedule: "0 * * * *" })],
		assets: { runWorkerFirst: true },
		env: {
			AI: bindings.ai(),
			ASSETS: bindings.assets(),
			CLERK_SECRET_KEY: bindings.secret(),
			VAPID_PRIVATE_KEY: bindings.secret(),
			CRON_SECRET: bindings.secret(),
			JAZZ_WORKER_SECRET: bindings.secret(),
			WEEKLY_BUDGET: bindings.secret(),
			INPUT_TOKEN_COST_PER_MILLION: bindings.secret(),
			CACHED_INPUT_TOKEN_COST_PER_MILLION: bindings.secret(),
			OUTPUT_TOKEN_COST_PER_MILLION: bindings.secret(),
			MAX_REQUEST_TOKENS: bindings.secret(),
		},
	},
})
