import { chromium } from "@playwright/test"
import fs from "node:fs/promises"
import path from "node:path"

let viewport = { width: 1200, height: 630 }

let DEFAULT_HEADING = "Tilly.social"
let DEFAULT_TAGLINE = "Be the Friend Who Remembers"

type CliArgs = {
	heading: string
	tagline: string
	out: string
}

async function main() {
	const args = parseCliArguments(process.argv)
	const icon = await loadIcon()
	const text = (value: string, size: number, y: number) => {
		const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
		const fontSize = Math.min(size, Math.floor(1320 / value.length))
		return `<text x="360" y="${y}" font-family="sans-serif" font-size="${fontSize}" font-weight="bold" fill="#050e0d">${escaped}</text>`
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${viewport.width}" height="${viewport.height}"><rect width="100%" height="100%" fill="#f8fdfc"/><image x="60" y="190" width="250" height="250" href="${icon}"/>${text(args.heading, 96, 303)}${text(args.tagline, 48, 380)}</svg>`
	let browser = await chromium.launch()
	try {
		let page = await browser.newPage({ viewport })
		await page.setContent(
			`<!doctype html><meta charset="utf-8"><body style="margin:0">${svg}`,
		)
		let outPath = path.resolve(args.out)
		await page.screenshot({ path: outPath, type: "png" })
		console.log(`OG image written to ${outPath}`)
	} finally {
		await browser.close()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})

function parseCliArguments(argv: Array<string>): CliArgs {
	let pairs: Record<string, string> = {}
	for (let raw of argv.slice(2)) {
		if (!raw.startsWith("--")) continue
		let body = raw.slice(2)
		let [key, ...rest] = body.split("=")
		if (!key) continue
		let value = rest.length > 0 ? rest.join("=") : ""
		pairs[key] = value
	}
	let heading = pairs.heading?.trim() ?? ""
	if (heading.length === 0) heading = DEFAULT_HEADING
	let tagline = pairs.tagline?.trim() ?? ""
	if (tagline.length === 0) tagline = DEFAULT_TAGLINE
	let out = pairs.out?.trim() ?? ""
	if (out.length === 0) {
		throw new Error("--out is required (example: --out=public/og.png)")
	}
	return { heading, tagline, out }
}

async function loadIcon(): Promise<string> {
	let iconPath = path.join(
		process.cwd(),
		"public",
		"app",
		"icons",
		"icon-512x512.png",
	)
	let buffer = await fs.readFile(iconPath)
	let base64 = Buffer.from(buffer).toString("base64")
	return `data:image/png;base64,${base64}`
}
