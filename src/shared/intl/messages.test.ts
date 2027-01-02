import { test, expect } from "bun:test"
import { baseServerMessages, deServerMessages } from "./messages.server"
test.each([baseServerMessages, deServerMessages])(
	"notification translations keep the reminder count",
	messages => {
		expect(
			messages["server.push.dueReminders.titleMany"]
				.match(/\{count\}/g)
				?.join(""),
		).toMatchInlineSnapshot(`"{count}"`)
	},
)
