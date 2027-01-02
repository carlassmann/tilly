import { beforeEach, expect, mock } from "bun:test"
import * as client from "./client"
import * as server from "./server"
import { setupJazzTestSync } from "jazz-tools/testing"

mock.module("#shared/public-env", () => client)
mock.module("#server/env", () => server)

if (typeof navigator.language === "undefined") {
	Object.defineProperty(navigator, "language", {
		value: "en-US",
		configurable: true,
	})
}

// Setup Jazz test sync globally (must be called before any test account creation)
await setupJazzTestSync()
beforeEach(() => expect.hasAssertions())

// Backs up architecture/expect-tests-no-booleans at runtime: a snapshot of a
// bare boolean hides the values it was computed from (docs/testing.md).
// Bun 1.5 passes depth zero even for nested values. Only the root has
// empty indentation in inline snapshots.
expect.addSnapshotSerializer({
	test: value => typeof value === "boolean" || value instanceof Boolean,
	serialize(value, _config, indentation, depth) {
		let primitive = value.valueOf()
		if (depth === 0 && indentation === "") {
			throw new Error(
				`Snapshotting a bare boolean (${primitive}) hides the values it was computed from. Snapshot the values themselves (docs/testing.md).`,
			)
		}
		return value instanceof Boolean ? `[Boolean: ${primitive}]` : String(value)
	},
})
