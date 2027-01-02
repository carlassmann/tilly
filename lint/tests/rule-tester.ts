import { test, expect } from "bun:test"
import ts from "typescript"
import { checkBooleans } from "../booleans"

type Case =
	| string
	| {
			code: string
			filename?: string
			name?: string
			errors?: { messageId: string; data?: unknown }[]
	  }
type Cases = { valid: Case[]; invalid: Case[] }
type Message = { ruleId: string; messageId: string }

export let ruleTester = {
	run(name: string, _rule: unknown, cases: Cases) {
		for (let item of [...cases.valid, ...cases.invalid]) {
			let {
				code,
				filename = "src/example.test.ts",
				errors = [],
			} = typeof item === "string" ? { code: item } : item
			test(`${name}: ${filename} ${code}`, () => {
				let result = Bun.spawnSync(
					[
						process.execPath,
						"lint",
						"--no-script",
						"--stdin",
						"--stdin-filename",
						filename.replace(/^\/project\//, ""),
						"-f",
						"json",
					],
					{ stdin: Buffer.from(code) },
				)
				if (result.exitCode === null || result.exitCode > 1)
					throw new Error(result.stderr.toString())
				let [{ messages }]: { messages: Message[] }[] = JSON.parse(
					result.stdout.toString(),
				)
				expect(
					messages
						.filter(m => m.ruleId === `architecture/${name}`)
						.map(m => m.messageId)
						.sort(),
				).toEqual(errors.map(e => e.messageId).sort())
			})
		}
	},
}

export function testBooleans(cases: Cases) {
	let inputs = [...cases.valid, ...cases.invalid].map((item, i) => ({
		...(typeof item === "string" ? { code: item } : item),
		path: `snapshot-${i}.ts`,
	}))
	let options = { strict: true, types: [], target: ts.ScriptTarget.ESNext }
	let host = ts.createCompilerHost(options)
	let read = host.readFile
	host.readFile = path => {
		let input = inputs.find(item => item.path === path)
		return input ? `export {};\n${input.code}` : read(path)
	}
	let program = ts.createProgram(
		inputs.map(i => i.path),
		options,
		host,
	)
	let checker = program.getTypeChecker()
	for (let { code, path, errors = [] } of inputs) {
		test(code, () => {
			let file = program.getSourceFile(path)
			if (!file) throw new Error(path)
			expect(checkBooleans(file, checker).map(i => i.messageId)).toEqual(
				errors.map(e => e.messageId),
			)
		})
	}
}
