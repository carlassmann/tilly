export type NotificationTimeSettings = {
	timezone?: string
	notificationTime?: string
	lastDeliveredAt?: Date
}

export function isPastNotificationTime(
	settings: NotificationTimeSettings,
	currentUtc: Date,
): boolean {
	const local = currentUtc.toLocaleTimeString("en-GB", {
		timeZone: settings.timezone || "UTC",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	})
	return local >= (settings.notificationTime || "12:00")
}

export function wasDeliveredToday(
	settings: NotificationTimeSettings,
	currentUtc: Date,
): boolean {
	const last = settings.lastDeliveredAt
	if (!last) return false
	const day = (date: Date) =>
		date.toLocaleDateString("sv-SE", { timeZone: settings.timezone || "UTC" })
	return day(currentUtc) === day(last) && isPastNotificationTime(settings, last)
}
