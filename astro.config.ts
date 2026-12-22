import { defineConfig, envField } from "astro/config"
import react from "@astrojs/react"
import { AstroPWAIntegration } from "@vite-pwa/astro"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"

import vercel from "@astrojs/vercel"
import cloudflare from "@astrojs/cloudflare"
import node from "@astrojs/node"

let useNodeAdapter = process.env.ASTRO_ADAPTER === "node"
let useCloudflareAdapter = process.env.ASTRO_ADAPTER === "cloudflare"
let runtimeAdapter = useNodeAdapter
	? node({ mode: "standalone" })
	: useCloudflareAdapter
		? cloudflare({
				imageService: "compile",
				prerenderEnvironment: "node",
			})
		: vercel()

// `work` serves the dev server on per-workspace URLs (e.g. over the tailnet)
// and passes them in WORK_URLS.
function workHosts(): string[] {
	let urls = process.env.WORK_URLS
	if (!urls) return []
	try {
		return Object.values(JSON.parse(urls) as Record<string, string>).map(
			url => new URL(url).hostname,
		)
	} catch {
		return []
	}
}

export default defineConfig({
	output: "server",
	adapter: runtimeAdapter,
	// The Cloudflare adapter would otherwise provision a KV namespace on deploy
	session: false,
	// The PWA integration writes the service worker here, but does not see the
	// output directory the Cloudflare adapter picks
	build: useCloudflareAdapter
		? { client: "../.cloudflare/output/v1/workers/default/assets/" }
		: {},
	devToolbar: { enabled: false },
	i18n: {
		locales: ["en", "de"],
		defaultLocale: "en",
		// src/middleware.ts picks the locale; every page has a locale prefix
		routing: "manual",
	},
	vite: {
		server: {
			allowedHosts: [".ngrok-free.app", ...workHosts()],
		},
		plugins: [
			tanstackRouter({
				target: "react",
				routesDirectory: "./src/app/routes",
				generatedRouteTree: "./src/app/routeTree.gen.ts",
			}),
			tailwindcss(),
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
		] as any,
	},
	integrations: [
		react({ compiler: true }),
		AstroPWAIntegration({
			registerType: "prompt",
			strategies: "buildSW",
			filename: "sw.js",
			manifest: false,
			maximumFileSizeToCacheInBytes: 5_000_000,
			buildSW: {
				swSrc: "src/app/sw.ts",
				globPatterns: [
					"_astro/**/*",
					"app/**/*.{css,html,ico,js,json,png,svg,txt,webp,woff2}",
					"favicon.ico",
				],
				globIgnores: ["**/images/**", "**/videos/**"],
			},
		}),
	],
	env: {
		schema: {
			CLOUDFLARE_ACCOUNT_ID: envField.string({
				context: "server",
				access: "secret",
				optional: true,
			}),
			CLOUDFLARE_AI_API_TOKEN: envField.string({
				context: "server",
				access: "secret",
				optional: true,
			}),
			CLERK_SECRET_KEY: envField.string({
				context: "server",
				access: "secret",
			}),
			PUBLIC_CLERK_PUBLISHABLE_KEY: envField.string({
				context: "client",
				access: "public",
			}),
			PUBLIC_CLERK_ACCOUNTS_URL: envField.string({
				context: "client",
				access: "public",
			}),
			PUBLIC_JAZZ_SYNC_SERVER: envField.string({
				context: "client",
				access: "public",
			}),
			PUBLIC_VAPID_KEY: envField.string({
				context: "client",
				access: "public",
			}),
			VAPID_PRIVATE_KEY: envField.string({
				context: "server",
				access: "secret",
			}),
			CRON_SECRET: envField.string({
				context: "server",
				access: "secret",
			}),
			PUBLIC_JAZZ_WORKER_ACCOUNT: envField.string({
				context: "client",
				access: "public",
			}),
			JAZZ_WORKER_SECRET: envField.string({
				context: "server",
				access: "secret",
			}),
			PUBLIC_ENABLE_PAYWALL: envField.boolean({
				context: "client",
				access: "public",
			}),
			WEEKLY_BUDGET: envField.number({
				context: "server",
				access: "secret",
			}),
			INPUT_TOKEN_COST_PER_MILLION: envField.number({
				context: "server",
				access: "secret",
			}),
			CACHED_INPUT_TOKEN_COST_PER_MILLION: envField.number({
				context: "server",
				access: "secret",
			}),
			OUTPUT_TOKEN_COST_PER_MILLION: envField.number({
				context: "server",
				access: "secret",
			}),
			MAX_REQUEST_TOKENS: envField.number({
				context: "server",
				access: "secret",
			}),
			PUBLIC_PLAUSIBLE_DOMAIN: envField.string({
				context: "client",
				access: "public",
				optional: true,
			}),
			PUBLIC_SYNTWIN_ENABLED: envField.boolean({
				context: "client",
				access: "public",
				default: true,
			}),
			PUBLIC_SYNTWIN_ROOM_ID: envField.string({
				context: "client",
				access: "public",
				default: "j97dc3ekdfj0hffadfwwqb19w98h3q3m",
			}),
		},
	},
})
