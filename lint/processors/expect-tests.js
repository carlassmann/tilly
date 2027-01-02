import ts from "typescript"
const EXPECT_TESTS_RULES = new Set([
	"expect-tests-only",
	"expect-tests-no-booleans",
])
const RULES = "the expect-tests rules"
const DOCS = "see docs/testing.md"
const MESSAGES = {
	missingInvariant: `Opting out of ${RULES} needs a reason: \`-- invariant: <why>\` (${DOCS}).`,
	blockDisable: `Block or file-wide eslint-disable of ${RULES} is not allowed. Opt out single assertions with eslint-disable-next-line and \`-- invariant: <why>\` (${DOCS}).`,
	unlimitedDisable: `eslint-disable without a rule list also disables ${RULES}. Name the rules to disable.`,
	inlineConfig: `Configuring ${RULES} inline is not allowed (${DOCS}).`,
}

export function directives(file) {
	let problems = [],
		skip = new Set()
	if (!/eslint|oxlint|bun-lint/.test(file.text)) return { problems, skip }
	let seen = new Set()
	function visit(node) {
		for (let range of [
			...(ts.getLeadingCommentRanges(file.text, node.pos) ?? []),
			...(ts.getTrailingCommentRanges(file.text, node.end) ?? []),
		]) {
			if (seen.has(range.pos)) continue
			seen.add(range.pos)
			let text = file.text
				.slice(range.pos + 2, range.end)
				.replace(/\*\/$/, "")
				.replace(/^\s*(oxlint|bun-lint)/, "eslint")
			let directive = parseDirective(text)
			if (!directive) continue
			let line = file.getLineAndCharacterOfPosition(range.pos).line + 1
			let id = checkDirective(directive)
			if (id) problems.push({ line, message: MESSAGES[id] })
			else if (
				directive.kind.startsWith("eslint-disable-") &&
				directive.rules.includes("architecture/expect-tests-no-booleans")
			)
				skip.add(line + Number(directive.kind.endsWith("next-line")))
		}
		ts.forEachChild(node, visit)
	}
	visit(file)
	return { problems, skip }
}
// Mirrors ESLint's directive syntax: `<kind> <rules> -- <description>`.
function parseDirective(commentValue) {
	let [body, ...descriptionParts] = commentValue.split(/\s-{2,}\s/u)
	let match =
		/^\s*(eslint-disable-next-line|eslint-disable-line|eslint-disable|eslint-enable|eslint)(?:\s|$)/u.exec(
			body,
		)
	if (!match) return null
	let kind = match[1]
	let rules = body
		.slice(match[0].length)
		.split(",")
		.map(entry => entry.trim().split(/[\s:]/u)[0].replaceAll(/["']/gu, ""))
		.filter(Boolean)
	let description = descriptionParts.join(" -- ").trim()
	return { kind, rules, description }
}

function checkDirective(directive) {
	if (!directive || directive.kind === "eslint-enable") return null
	let targetsRule = directive.rules.some(isExpectTestsRule)
	if (directive.kind === "eslint") {
		return targetsRule ? "inlineConfig" : null
	}
	if (directive.rules.length === 0) return "unlimitedDisable"
	if (!targetsRule) return null
	if (directive.kind === "eslint-disable") return "blockDisable"
	return hasInvariantReason(directive.description) ? null : "missingInvariant"
}

function isExpectTestsRule(ruleId) {
	return EXPECT_TESTS_RULES.has(ruleId.split("/").at(-1))
}

function hasInvariantReason(description) {
	let reason = /^invariant:(.*)$/su.exec(description)?.[1]
	return Boolean(reason?.trim())
}
