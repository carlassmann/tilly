import js from "@eslint/js"
import tseslint from "@typescript-eslint/eslint-plugin"
import tsparser from "@typescript-eslint/parser"
import reactHooks from "eslint-plugin-react-hooks"
import react from "eslint-plugin-react"
import globals from "globals"
import { version as reactVersion } from "react"
import astro from "eslint-plugin-astro"
import architecture from "eslint-plugin-architecture"

let featureRoots = [
	{
		path: "src/app/features",
		allowedZones: ["screens", "widgets", "parts", "hooks", "lib"],
	},
	{
		path: "src/server/features",
		allowedZones: ["handlers", "operations", "lib", "middleware", "apps"],
	},
]

let architectureOptions = { featureRoots }

let testFiles = [
	"src/**/*.{test,spec}.{ts,tsx}",
	"src/**/*.test-d.ts",
	"src/**/test-helpers.{ts,tsx}",
	"test-stubs/**/*.ts",
]

let testOnlyMessage =
	"Only test files and test-helpers may use the test framework (docs/testing.md)."
let testOnlyModules = ["vitest", "chai", "expect"].map(name => ({
	name,
	message: testOnlyMessage,
}))
let testOnlyGlobals = ["expect", "assert", "chai", "vi", "vitest"].map(
	name => ({ name, message: testOnlyMessage }),
)

let commonRules = {
	"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
	"@typescript-eslint/no-explicit-any": "error",
}

let reactRules = {
	...react.configs.recommended.rules,
	...reactHooks.configs.recommended.rules,
	"react/react-in-jsx-scope": "off",
}

let browserGlobals = {
	...globals.browser,
	...globals.serviceworker,
	React: "readonly",
	NotificationPermission: "readonly",
}

export default [
	js.configs.recommended,
	{
		files: ["src/**/*.{ts,tsx,js,jsx}"],
		languageOptions: {
			parser: tsparser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module", jsx: true },
			globals: browserGlobals,
		},
		plugins: {
			"@typescript-eslint": tseslint,
			"react-hooks": reactHooks,
			react,
		},
		rules: {
			...tseslint.configs.recommended.rules,
			...reactRules,
			...commonRules,
		},
		settings: { react: { version: reactVersion } },
	},
	...astro.configs.recommended,
	{
		files: ["src/**/*.astro"],
		languageOptions: {
			parser: astro.parser,
			parserOptions: { parser: tsparser, extraFileExtensions: [".astro"] },
			globals: { ...browserGlobals, Astro: "readonly" },
		},
		plugins: { "@typescript-eslint": tseslint },
		rules: { ...tseslint.configs.recommended.rules, ...commonRules },
	},
	{
		files: ["scripts/**/*.{js,ts,tsx}", "vitest.config.ts"],
		languageOptions: {
			parser: tsparser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module" },
			globals: { ...globals.node, URL: "readonly" },
		},
		plugins: { "@typescript-eslint": tseslint },
		rules: commonRules,
	},
	{
		files: [
			"src/app/features/{people,reminders,notes,assistant,settings}/**/*.{ts,tsx}",
		],
		ignores: ["**/*.test.ts"],
		plugins: { architecture },
		rules: {
			"architecture/no-feature-part-composition": [
				"error",
				architectureOptions,
			],
			"architecture/no-local-subcomponents": ["error", architectureOptions],
			"architecture/no-widget-composition": ["error", architectureOptions],
			"architecture/no-utility-definitions-in-ui-modules": [
				"error",
				architectureOptions,
			],
			"architecture/no-deep-feature-imports": ["error", architectureOptions],
			"architecture/no-loose-feature-module-imports": [
				"error",
				architectureOptions,
			],
			"architecture/only-screens-and-widgets-may-import-parts": [
				"error",
				architectureOptions,
			],
			"architecture/only-routes-may-import-screens": [
				"error",
				architectureOptions,
			],
		},
	},
	{
		files: ["src/app/routes/**/*.{ts,tsx}"],
		plugins: { architecture },
		rules: {
			"architecture/no-deep-feature-imports": ["error", architectureOptions],
			"architecture/no-loose-feature-module-imports": [
				"error",
				architectureOptions,
			],
			"architecture/only-screens-and-widgets-may-import-parts": [
				"error",
				architectureOptions,
			],
		},
	},
	{
		files: [
			"src/app/components/**/*.{ts,tsx}",
			"src/app/hooks/**/*.{ts,tsx}",
			"src/app/lib/**/*.{ts,tsx}",
		],
		plugins: { architecture },
		rules: {
			"architecture/no-deep-feature-imports": ["error", architectureOptions],
			"architecture/only-routes-may-import-screens": [
				"error",
				architectureOptions,
			],
			"architecture/only-screens-and-widgets-may-import-parts": [
				"error",
				architectureOptions,
			],
		},
	},
	{
		files: ["src/server/features/**/*.ts"],
		ignores: ["**/*.test.ts"],
		plugins: { architecture },
		rules: {
			"architecture/no-feature-part-composition": [
				"error",
				architectureOptions,
			],
			"architecture/no-utility-definitions-in-ui-modules": [
				"error",
				architectureOptions,
			],
			"architecture/no-deep-feature-imports": ["error", architectureOptions],
			"architecture/no-loose-feature-module-imports": [
				"error",
				architectureOptions,
			],
			"architecture/only-screens-and-widgets-may-import-parts": [
				"error",
				architectureOptions,
			],
			"architecture/only-router-may-import-handlers": [
				"error",
				architectureOptions,
			],
			"architecture/only-handlers-may-import-operations": [
				"error",
				architectureOptions,
			],
		},
	},
	{
		files: ["src/server/main.ts"],
		plugins: { architecture },
		rules: {
			"architecture/no-loose-feature-module-imports": [
				"error",
				architectureOptions,
			],
		},
	},
	{
		files: ["tools/**/*.ts"],
		languageOptions: {
			parser: tsparser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module" },
			globals: globals.node,
		},
		plugins: { "@typescript-eslint": tseslint },
		rules: { ...tseslint.configs.recommended.rules, ...commonRules },
	},
	{
		files: ["e2e/**/*.ts"],
		languageOptions: {
			parser: tsparser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module" },
			globals: globals.node,
		},
		plugins: { "@typescript-eslint": tseslint },
		rules: { ...tseslint.configs.recommended.rules, ...commonRules },
	},
	{
		files: ["test-stubs/**/*.ts"],
		languageOptions: {
			parser: tsparser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module" },
		},
		plugins: { "@typescript-eslint": tseslint },
		rules: commonRules,
	},
	{
		// Unit tests are expect tests (docs/testing.md). The syntactic rule
		// covers all of src, so a helper in an ordinary file cannot hide a
		// hand-written assertion. The processor reports opt-outs of the rules
		// that lack an `invariant:` reason.
		files: ["src/**/*.{ts,tsx}", "test-stubs/**/*.ts"],
		ignores: ["src/app/routeTree.gen.ts"],
		plugins: { architecture },
		processor: "architecture/expect-tests",
		rules: { "architecture/expect-tests-only": "error" },
	},
	{
		// Only test files and their helpers may use the test framework, so the
		// type-aware rule below sees every expect(...).
		files: ["src/**/*.{ts,tsx}"],
		ignores: testFiles,
		rules: {
			"no-restricted-imports": [
				"error",
				{ paths: testOnlyModules, patterns: ["@vitest/*"] },
			],
			"no-restricted-globals": ["error", ...testOnlyGlobals],
		},
	},
	{
		// Type information is only loaded for these files, from the smaller
		// test tsconfig, to keep linting fast. The tsconfig must include every
		// file matched here.
		files: testFiles,
		languageOptions: {
			parserOptions: {
				project: "./tsconfig.vitest.json",
				tsconfigRootDir: import.meta.dirname,
			},
		},
		plugins: { architecture },
		rules: { "architecture/expect-tests-no-booleans": "error" },
	},
	{
		ignores: [
			"**/dist/",
			"build/",
			"node_modules/",
			"*.config.{js,mjs,ts}",
			"*.setup.ts",
			"vercel.ts",
			".vercel/",
			".astro/",
			".cloudflare/",
		],
	},
]
