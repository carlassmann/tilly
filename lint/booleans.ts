import ts from "typescript"

export function checkBooleans(file: ts.SourceFile, checker: ts.TypeChecker) {
	let issues: { line: number; messageId: string }[] = []
	let names = new Set(["expect"])
	for (let statement of file.statements) {
		if (
			!ts.isImportDeclaration(statement) ||
			!ts.isStringLiteral(statement.moduleSpecifier) ||
			statement.moduleSpecifier.text !== "bun:test"
		)
			continue
		let bindings = statement.importClause?.namedBindings
		if (bindings && ts.isNamedImports(bindings)) {
			for (let item of bindings.elements)
				if ((item.propertyName ?? item.name).text === "expect")
					names.add(item.name.text)
		}
	}
	function report(node: ts.Node, messageId: string) {
		issues.push({
			line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
			messageId,
		})
	}
	function boolean(type: ts.Type): boolean {
		return type.isUnion()
			? type.types.every(boolean)
			: !!(type.flags & ts.TypeFlags.BooleanLike)
	}
	function list(type: ts.Type) {
		if (!checker.isTupleType(type) && !checker.isArrayType(type)) return false
		let item = checker.getIndexTypeOfType(type, ts.IndexKind.Number)
		return !!item && boolean(item)
	}
	function isBoolean(node: ts.Node) {
		return boolean(checker.getTypeAtLocation(node))
	}
	function literal(node: ts.Expression) {
		return (
			ts.isLiteralExpression(node) ||
			node.kind === ts.SyntaxKind.TrueKeyword ||
			node.kind === ts.SyntaxKind.FalseKeyword ||
			node.kind === ts.SyntaxKind.NullKeyword
		)
	}
	function converted(node: ts.Expression) {
		if (ts.isCallExpression(node)) {
			let fn = node.expression
			if (ts.isPropertyAccessExpression(fn) && fn.name.text === "toString")
				return isBoolean(fn.expression)
			if (
				node.arguments.length &&
				["String", "Number", "JSON.stringify"].includes(fn.getText(file))
			) {
				let type = checker.getTypeAtLocation(node.arguments[0])
				return boolean(type) || list(type)
			}
		}
		if (ts.isConditionalExpression(node))
			return (
				isBoolean(node.condition) &&
				literal(node.whenTrue) &&
				literal(node.whenFalse)
			)
		if (ts.isPrefixUnaryExpression(node))
			return (
				[
					ts.SyntaxKind.PlusToken,
					ts.SyntaxKind.MinusToken,
					ts.SyntaxKind.TildeToken,
				].includes(node.operator) && isBoolean(node.operand)
			)
		return (
			ts.isBinaryExpression(node) &&
			node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
			(isBoolean(node.left) || isBoolean(node.right))
		)
	}
	function inspect(node: ts.Expression, field = false): void {
		if (ts.isParenthesizedExpression(node) || ts.isSpreadElement(node))
			return inspect(node.expression, field)
		if (!field && converted(node)) report(node, "convertedBoolean")
		if (ts.isTemplateExpression(node))
			for (let { expression } of node.templateSpans)
				if (isBoolean(expression)) report(expression, "booleanInTemplate")
		if (ts.isArrayLiteralExpression(node))
			for (let item of node.elements) inspect(item, field)
		if (ts.isObjectLiteralExpression(node))
			for (let item of node.properties)
				if (ts.isPropertyAssignment(item)) inspect(item.initializer, true)
	}
	function subject(call: ts.CallExpression) {
		let fn = call.expression
		let variant = ts.isPropertyAccessExpression(fn) ? fn.name.text : undefined
		if (variant && variant !== "soft" && variant !== "poll") return
		let id = ts.isPropertyAccessExpression(fn) ? fn.expression : fn
		let value = call.arguments[0]
		if (!value || !ts.isIdentifier(id) || !names.has(id.text)) return
		let type = checker.getTypeAtLocation(value)
		if (variant === "poll") {
			let [signature] = type.getCallSignatures()
			if (!signature) return
			type = checker.getReturnTypeOfSignature(signature)
		}
		let parent = call.parent
		if (
			variant === "poll" ||
			(ts.isPropertyAccessExpression(parent) && parent.name.text === "resolves")
		)
			type = checker.getAwaitedType(type) ?? type
		if (boolean(type)) report(value, "booleanSubject")
		else if (list(type)) report(value, "booleanArray")
		else if (variant !== "poll") inspect(value)
	}
	function visit(node: ts.Node) {
		if (ts.isNewExpression(node) && node.expression.getText(file) === "Boolean")
			report(node, "boxedBoolean")
		if (ts.isCallExpression(node)) subject(node)
		ts.forEachChild(node, visit)
	}
	visit(file)
	return issues
}
