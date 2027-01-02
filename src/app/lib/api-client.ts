import type { Registration, TestNotification } from "#shared/push"

export function pushRequest(
	authToken: string,
	body: typeof Registration.Type | typeof TestNotification.Type,
) {
	const path = "endpoint" in body ? "send-test-notification" : "register"
	return fetch(`/api/push/${path}`, {
		method: "POST",
		headers: {
			Authorization: `Jazz ${authToken}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	})
}
