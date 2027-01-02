import { cloudflare } from "@cloudflare/vite-plugin"
import { build, defineConfig, loadEnv, type Plugin } from "vite"
import { readFileSync, readdirSync } from "node:fs"
import { createHash } from "node:crypto"
import { pages } from "./src/www/site.ts"

export default defineConfig(({ command, mode, isPreview }) => {
	const env = loadEnv(mode, process.cwd(), "PUBLIC_")
	const services: Record<string, string> = JSON.parse(
		process.env.WORK_URLS ?? "{}",
	)
	if (command === "serve" && services.sync)
		process.env.PUBLIC_JAZZ_SYNC_SERVER = services.sync.replace(/^http/, "ws")
	const routes = pages({
		guide:
			env.PUBLIC_SYNTWIN_ENABLED !== "false" &&
			env.PUBLIC_SYNTWIN_ROOM_ID !== "",
		origin: env.PUBLIC_SITE_URL || "https://www.tilly.social",
	})
	const domain = env.PUBLIC_PLAUSIBLE_DOMAIN
	const analytics =
		command === "build" && domain && /^[\w.-]+$/.test(domain)
			? `<script defer data-domain="${domain}" src="/plausible/js/script.tagged-events.js"></script>`
			: ""
	async function render(template: string, path: string) {
		const { head, html, lang } = await routes.get(path)!()
		return template
			.replace('lang="en"', `lang="${lang}"`)
			.replace(
				"<!--head-->",
				() => head + (path === "/demo/phone" ? "" : analytics),
			)
			.replace("<!--page-->", () => html)
	}
	const site: Plugin = {
		name: "tilly-pages",
		enforce: "post",
		applyToEnvironment: environment => environment.name === "client",
		configureServer(server) {
			// Node serves local API calls so contributors can run without a Cloudflare login.
			for (const [key, value] of Object.entries(
				loadEnv(mode, process.cwd(), ""),
			))
				process.env[key] ??= value
			server.middlewares.use(async (req, res, next) => {
				try {
					const url = new URL(req.url ?? "/", `http://${req.headers.host}`)
					const path = url.pathname
					if (path.startsWith("/api/")) {
						const { api } = await server.ssrLoadModule("/src/server/main.ts")
						const headers = new Headers()
						for (const [key, value] of Object.entries(req.headers))
							if (value) headers.set(key, String(value))
						const chunks: Buffer[] = []
						for await (const chunk of req) chunks.push(chunk)
						const response: Response = await api.handler(
							new Request(url, {
								method: req.method,
								headers,
								body: chunks.length ? Buffer.concat(chunks) : undefined,
							}),
						)
						res.writeHead(response.status, Object.fromEntries(response.headers))
						if (response.body)
							for await (const chunk of response.body) res.write(chunk)
						res.end()
						return
					}
					if (path === "/") {
						res.writeHead(302, {
							Location: req.headers["accept-language"]?.startsWith("de")
								? "/de/"
								: "/en/",
						})
						res.end()
						return
					}
					if (
						path.includes(".") ||
						path.startsWith("/@") ||
						path.startsWith("/node_modules/") ||
						path.startsWith("/__")
					)
						return next()
					const key = /^\/app(\/|$)/.test(path)
						? "/app/"
						: /^\/(de|en)$/.test(path)
							? path + "/"
							: path.replace(/(.{4,})\/$/, "$1")
					const found = routes.has(key)
					const template = await server.transformIndexHtml(
						path,
						readFileSync("index.html", "utf8"),
					)
					const html = await render(
						template,
						found ? key : path.startsWith("/de/") ? "/de/404" : "/en/404",
					)
					res.writeHead(found ? 200 : 404, {
						"Content-Type": "text/html; charset=utf-8",
					})
					res.end(html)
				} catch (error) {
					next(error)
				}
			})
		},
		generateBundle: {
			order: "post",
			async handler(_, bundle) {
				const index = bundle["index.html"]
				if (index?.type !== "asset")
					throw new Error("Missing Vite page template")
				delete bundle["index.html"]
				const files = ["/app/", "/favicon.ico"]
				const hash = createHash("sha256")
				for (const path of routes.keys()) {
					const source = await render(String(index.source), path)
					this.emitFile({
						type: "asset",
						fileName:
							path.slice(1) + (path.endsWith("/") ? "index" : "") + ".html",
						source,
					})
					if (path === "/app/") hash.update(source)
				}
				for (const name of Object.keys(bundle).sort())
					if (name.startsWith("assets/")) files.push("/" + name)
				for (const name of readdirSync("public/app", {
					recursive: true,
					encoding: "utf8",
				}).sort()) {
					if (!/\.(png|svg|ico|json|webp)$/.test(name)) continue
					files.push("/app/" + name)
					hash.update(readFileSync("public/app/" + name))
				}
				const release =
					"tilly-shell-" +
					hash.update(JSON.stringify(files)).digest("hex").slice(0, 16)
				const result = await build({
					configFile: false,
					publicDir: false,
					define: {
						PRECACHE: JSON.stringify(files),
						RELEASE: JSON.stringify(release),
					},
					build: {
						write: false,
						lib: { entry: "src/app/sw.ts", name: "TillySW", formats: ["iife"] },
					},
				})
				const output = Array.isArray(result) ? result[0] : result
				if (!("output" in output))
					throw new Error("Failed to build service worker")
				this.emitFile({
					type: "asset",
					fileName: "sw.js",
					source: output.output[0].code,
				})
			},
		},
	}
	return {
		envPrefix: "PUBLIC_",
		resolve: { tsconfigPaths: true },
		server: {
			allowedHosts: Object.values(services).map(url => new URL(url).hostname),
			strictPort: true,
		},
		plugins: [
			command === "build" || isPreview
				? cloudflare({ remoteBindings: false })
				: null,
			site,
		],
	}
})
