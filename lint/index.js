import deep from "./rules/no-deep-feature-imports.js"
import loose from "./rules/no-loose-feature-module-imports.js"
import operations from "./rules/only-handlers-may-import-operations.js"
import handlers from "./rules/only-router-may-import-handlers.js"
import snapshots from "./rules/expect-tests-only.js"

export default {
	meta: { name: "architecture" },
	rules: Object.fromEntries(
		[deep, loose, operations, handlers, snapshots].map(rule => [
			rule.name,
			{
				meta: rule.meta,
				create(context) {
					const path = context.filename.replaceAll("\\", "/")
					const enabled =
						rule === snapshots
							? /(?:^|\/)(src|test-stubs)\//.test(path) &&
								!path.endsWith("test-stubs/setup.ts")
							: /(?:^|\/)src\/(app|server)\//.test(path) &&
								!path.includes("/app/client/") &&
								!/\.(test|spec)\./.test(path)
					return enabled ? rule.create(context) : {}
				},
			},
		]),
	),
}
