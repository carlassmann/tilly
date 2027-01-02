// Workers populates process.env from runtime bindings under nodejs_compat.
// Never pass this module's values to Vite's define or the browser bundle.
function required(name: string) {
	const value = process.env[name]
	if (!value) throw new Error(`Missing Worker binding: ${name}`)
	return value
}
function numeric(name: string) {
	const value = Number(required(name))
	if (!Number.isFinite(value))
		throw new Error(`Invalid Worker binding: ${name}`)
	return value
}
export const CLERK_SECRET_KEY = required("CLERK_SECRET_KEY")
export const JAZZ_WORKER_SECRET = required("JAZZ_WORKER_SECRET")
export const VAPID_PRIVATE_KEY = required("VAPID_PRIVATE_KEY")
export const CRON_SECRET = required("CRON_SECRET")
export const MAX_REQUEST_TOKENS = numeric("MAX_REQUEST_TOKENS")
export const WEEKLY_BUDGET = numeric("WEEKLY_BUDGET")
export const INPUT_TOKEN_COST_PER_MILLION = numeric(
	"INPUT_TOKEN_COST_PER_MILLION",
)
export const CACHED_INPUT_TOKEN_COST_PER_MILLION = numeric(
	"CACHED_INPUT_TOKEN_COST_PER_MILLION",
)
export const OUTPUT_TOKEN_COST_PER_MILLION = numeric(
	"OUTPUT_TOKEN_COST_PER_MILLION",
)
export const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID
export const CLOUDFLARE_AI_API_TOKEN = process.env.CLOUDFLARE_AI_API_TOKEN
