import { Schema } from "effect"

export const Registration = Schema.Struct({
	notificationSettingsId: Schema.String.check(
		Schema.isPattern(/^[a-zA-Z0-9_-]+$/),
	),
})
export const TestNotification = Schema.Struct({ endpoint: Schema.String })
