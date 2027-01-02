import type { KnipConfig } from "knip"
export default {
	entry: [
		"test-stubs/setup.ts",
		"lint/index.js",
		"lint/check.ts",
		"src/**/*.test.ts",
		"src/main.ts",
		"src/app/sw.ts",
		"src/server/cloudflare.ts",
		"vite.config.ts",
		"cloudflare.config.ts",
		"scripts/*.{ts,js}",
	],
	project: ["src/**/*.ts", "scripts/**/*.{ts,js}"],
	ignoreExportsUsedInFile: true,
} satisfies KnipConfig
