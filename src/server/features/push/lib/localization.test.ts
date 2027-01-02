import { describe, expect, test } from "bun:test"
import { createTestPayload } from "./localization"

describe("createTestPayload", () => {
	// Without isTest the service worker treats it as a reminder and hides it
	// when nothing is due or the settings page is open
	test("marks the payload as a test", () => {
		expect(createTestPayload("en", "user-1")).toMatchInlineSnapshot(`
			{
			  "body": "This is a test push notification. Your device is configured correctly! 🚀",
			  "icon": "/favicon.ico",
			  "isTest": true,
			  "title": "Test Notification",
			  "url": "/app/settings",
			  "userId": "user-1",
			}
		`)
	})
})
