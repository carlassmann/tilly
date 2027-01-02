import ts from "typescript"
import { checkBooleans } from "./booleans"
import { directives } from "./processors/expect-tests.js"

let config = ts.getParsedCommandLineOfConfigFile(
	"tsconfig.json",
	{},
	{
		...ts.sys,
		onUnRecoverableConfigFileDiagnostic(d) {
			throw new Error(String(d.messageText))
		},
	},
)
if (!config || config.errors.length)
	throw new Error("Cannot load tsconfig.json")
let program = ts.createProgram(config.fileNames, config.options)
let checker = program.getTypeChecker()
for (let path of config.fileNames) {
	if (!/\/(src|test-stubs)\//.test(path)) continue
	let file = program.getSourceFile(path)
	if (!file) throw new Error(`Missing source: ${path}`)
	let { problems, skip } = directives(file)
	for (let { line, message } of problems) fail(path, line, message)
	if (!/(\.(test|spec|test-d)|\/test-helpers)\.tsx?$|\/test-stubs\//.test(path))
		continue
	for (let { line, messageId } of checkBooleans(file, checker)) {
		if (!skip.has(line))
			fail(
				path,
				line,
				`${messageId}: snapshot the underlying values (docs/testing.md)`,
			)
	}
}
function fail(path: string, line: number, message: string) {
	console.error(`${path}:${line}: ${message}`)
	process.exitCode = 1
}
