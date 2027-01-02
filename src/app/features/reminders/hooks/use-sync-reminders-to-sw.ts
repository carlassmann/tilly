import type { co } from "jazz-tools"
import { Person, isDeleted } from "#shared/schema/user"
export function extractRemindersForSync(
	people: Iterable<co.loaded<
		typeof Person,
		{ reminders: { $each: true } }
	> | null>,
) {
	let reminders: { id: string; dueAtDate: string }[] = []
	for (let person of people) {
		if (!person?.reminders || isDeleted(person)) continue
		for (let reminder of person.reminders.values()) {
			if (!reminder || reminder.done || isDeleted(reminder)) continue
			reminders.push({ id: reminder.$jazz.id, dueAtDate: reminder.dueAtDate })
		}
	}
	return reminders
}
