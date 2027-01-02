import { readFileSync } from "node:fs"
import manifest from "../package.json" with { type: "json" }

const policy = readFileSync(
	new URL("../docs/dependencies.md", import.meta.url),
	"utf8",
)
const documented = new Set(
	policy
		.split("\n")
		.filter(line => line.startsWith("- ") && line.includes(": "))
		.flatMap(line =>
			Array.from(line.split(": ")[0].matchAll(/`([^`]+)`/g), match => match[1]),
		),
)
const installed = new Set(
	Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }),
)
for (const name of installed) {
	if (!documented.has(name))
		throw new Error(`Justify ${name} in docs/dependencies.md`)
}
for (const name of documented) {
	if (!installed.has(name))
		throw new Error(`Remove the obsolete ${name} entry in docs/dependencies.md`)
}
