export { baseServerMessages, deServerMessages }

let baseServerMessages = {
	"server.push.test-title": "Test Notification",
	"server.push.test-body":
		"This is a test push notification. Your device is configured correctly! 🚀",
	"server.push.dueReminders.titleOne": "You have one reminder due today",
	"server.push.dueReminders.titleMany": "You have {count} reminders due today",
	"server.push.dueReminders.body":
		"A few moments to reach out could brighten someone's day ✨",
	"server.push.assistantComplete.title": "Tilly has a response for you",
	"server.push.assistantComplete.body": "Your message has been answered ✨",

	"server.error.notificationSettingsNotConfigured":
		"NotificationSettings not configured",
	"server.error.deviceNotInList": "the device is not in the device list.",
	"server.error.failedToSendNotification":
		"Failed to send notification to the Push Notification Server.",
}

let deServerMessages: typeof baseServerMessages = {
	"server.push.test-title": "Test-Benachrichtigung",
	"server.push.test-body":
		"Das ist eine Test-Push-Benachrichtigung. Dein Gerät ist korrekt konfiguriert!",
	"server.push.dueReminders.titleOne": "Du hast eine Erinnerung heute",
	"server.push.dueReminders.titleMany": "Du hast {count} Erinnerungen heute",
	"server.push.dueReminders.body":
		"Manchmal reicht ein kleiner Moment, um jemandem den Tag zu versüßen ✨",
	"server.push.assistantComplete.title": "Tilly hat eine Antwort für dich",
	"server.push.assistantComplete.body": "Deine Nachricht wurde beantwortet ✨",

	"server.error.notificationSettingsNotConfigured":
		"Benachrichtigungseinstellungen nicht konfiguriert",
	"server.error.deviceNotInList": "Das Gerät ist nicht in der Geräteliste.",
	"server.error.failedToSendNotification":
		"Benachrichtigung konnte nicht an den Push-Benachrichtigungsserver gesendet werden.",
}
