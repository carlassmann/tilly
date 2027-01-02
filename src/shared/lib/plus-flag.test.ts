import { describe, expect, it } from "bun:test"
import { hasPlusFlag } from "./plus-flag"

describe("hasPlusFlag", () => {
	it("grants plus only for plus: true", () => {
		let metadataCases = [
			{ plus: true },
			{ plus: "true" },
			{ plus: false },
			{},
			null,
			undefined,
		]
		let granted = metadataCases.map(metadata => ({
			metadata,
			grantsPlus: hasPlusFlag(metadata),
		}))
		expect(granted).toMatchInlineSnapshot(`
			[
			  {
			    "grantsPlus": true,
			    "metadata": {
			      "plus": true,
			    },
			  },
			  {
			    "grantsPlus": false,
			    "metadata": {
			      "plus": "true",
			    },
			  },
			  {
			    "grantsPlus": false,
			    "metadata": {
			      "plus": false,
			    },
			  },
			  {
			    "grantsPlus": false,
			    "metadata": {},
			  },
			  {
			    "grantsPlus": false,
			    "metadata": null,
			  },
			  {
			    "grantsPlus": false,
			    "metadata": undefined,
			  },
			]
		`)
	})
})
