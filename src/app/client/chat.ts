import { Assistant } from "#shared/schema/user"
import type { TillyUIMessage } from "#shared/tools/tools"
import { createPerson } from "#shared/tools/person-create"
import { userQuestionExecute } from "#shared/tools/user-question"
import { createAddToolResult } from "../features/assistant/lib/add-tool-result"
import type { Account } from "./jazz"
import type { Action, Line } from "./model"
import { toolUndo } from "./tool-undo"

function parse(raw: string): TillyUIMessage {
	return JSON.parse(raw)
}

type ToolPart = Exclude<TillyUIMessage["parts"][number], { type: "text" }>

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value)
}

// Saved outputs are untyped JSON. Keep only a short, plain-text preview in the UI.
function completed(
	{ type, output }: ToolPart,
	locale: string,
): Line | undefined {
	if (!isRecord(output)) return
	const t = (en: string, de: string) => (locale === "de" ? de : en)
	function card(title: string, detail: string, people: string[] = []): Line {
		return {
			user: false,
			text: detail.length > 180 ? `${detail.slice(0, 180)}…` : detail,
			call: "",
			choices: [],
			result: { title, people, reminders: type.includes("Reminder") },
		}
	}
	if (typeof output.error === "string")
		return card(t("Action failed", "Aktion fehlgeschlagen"), output.error)
	if (output.cancelled === true) return card(t("Cancelled", "Abgebrochen"), "")
	switch (type) {
		case "tool-userQuestion": {
			if (typeof output.question !== "string") return
			const answer = output.answerLabel ?? output.answer
			if (typeof answer === "string") return card(output.question, answer)
			if (typeof answer === "boolean")
				return card(output.question, answer ? t("Yes", "Ja") : t("No", "Nein"))
			return
		}
		case "tool-listPeople":
		case "tool-listNotes":
		case "tool-listReminders": {
			const [items, label] =
				type === "tool-listPeople"
					? [output.people, t("People", "Personen")]
					: type === "tool-listNotes"
						? [output.notes, t("Notes", "Notizen")]
						: [output.reminders, t("Reminders", "Erinnerungen")]
			if (!Array.isArray(items)) return
			const people = new Set<string>()
			for (const item of items) {
				if (!isRecord(item)) continue
				const person = type === "tool-listPeople" ? item : item.person
				if (isRecord(person) && typeof person.id === "string")
					people.add(person.id)
				if (people.size === 3) break
			}
			return card(
				`${label}: ${items.length}`,
				typeof output.searchQuery === "string" ? output.searchQuery : "",
				[...people],
			)
		}
		case "tool-getPersonDetails": {
			if (
				typeof output.name !== "string" ||
				typeof output.personId !== "string"
			)
				return
			const notes = Array.isArray(output.notes) ? output.notes.length : 0
			const reminders = Array.isArray(output.reminders)
				? output.reminders.length
				: 0
			return card(
				output.name,
				t(
					`Notes: ${notes} · Reminders: ${reminders}`,
					`Notizen: ${notes} · Erinnerungen: ${reminders}`,
				),
				[output.personId],
			)
		}
	}
	const current = output.current
	if (!isRecord(current)) return
	const title = {
		"tool-createPerson": t("Person added", "Person hinzugefügt"),
		"tool-updatePerson": t("Person updated", "Person aktualisiert"),
		"tool-deletePerson": t("Person deleted", "Person gelöscht"),
		"tool-addNote": t("Note added", "Notiz hinzugefügt"),
		"tool-editNote": t("Note updated", "Notiz aktualisiert"),
		"tool-deleteNote": t("Note deleted", "Notiz gelöscht"),
		"tool-addReminder": t("Reminder added", "Erinnerung hinzugefügt"),
		"tool-updateReminder":
			current.done === true
				? t("Reminder completed", "Erinnerung erledigt")
				: t("Reminder updated", "Erinnerung aktualisiert"),
		"tool-removeReminder": t("Reminder deleted", "Erinnerung gelöscht"),
	}[type]
	const detail = current.name ?? current.content ?? current.text
	if (typeof title !== "string" || typeof detail !== "string") return
	const date =
		typeof current.dueAtDate === "string" ? `${current.dueAtDate} · ` : ""
	return card(
		title,
		date + detail,
		typeof current.personId === "string" ? [current.personId] : [],
	)
}

export function lines(messages: Iterable<string>, locale: string) {
	const result: Line[] = []
	const yesNo = [
		{ label: locale === "de" ? "Ja" : "Yes", value: true },
		{ label: locale === "de" ? "Nein" : "No", value: false },
	]
	for (const raw of messages) {
		try {
			const msg = parse(raw)
			let text = ""
			function flushText() {
				if (text.trim())
					result.push({
						user: msg.role === "user",
						text,
						call: "",
						choices: [],
					})
				text = ""
			}
			for (const p of msg.parts) {
				if (p.type === "text") {
					if (typeof p.text === "string") text += p.text
					continue
				}
				flushText()
				if (p.state === "output-available") {
					const line = completed(p, locale)
					if (line) {
						const undo =
							msg.role === "assistant" ? toolUndo(p.type, p.output) : undefined
						result.push(undo ? { ...line, undo } : line)
					}
					continue
				}
				if (msg.role !== "assistant") continue
				if (p.type === "tool-createPerson" && p.state === "input-available")
					result.push({
						user: false,
						text: `${locale === "de" ? "Hinzufügen" : "Add"} ${p.input.name}? ${p.input.summary ?? ""}`,
						call: p.toolCallId,
						choices: [
							{ label: locale === "de" ? "Erstellen" : "Create", value: true },
							{ label: locale === "de" ? "Abbrechen" : "Cancel", value: false },
						],
					})
				if (p.type === "tool-userQuestion" && p.state === "input-available")
					result.push({
						user: false,
						text: p.input.question,
						call: p.toolCallId,
						choices: p.input.options
							? [
									...p.input.options,
									{
										label: locale === "de" ? "Abbrechen" : "Cancel",
										value: false,
									},
								]
							: yesNo,
					})
			}
			flushText()
		} catch {
			continue
		}
	}
	return result
}

export async function answerQuestion(
	input: Parameters<typeof userQuestionExecute>[0],
	value: string | boolean,
	locale: string,
) {
	// Option values are strings. Only a question with options reserves false for Cancel.
	if (input.options) {
		if (value === false)
			return {
				cancelled: true,
				reason:
					locale === "de"
						? "Benutzer hat die Frage abgebrochen"
						: "User cancelled the question",
			}
		const option = input.options.find(o => o.value === value)
		if (typeof value !== "string" || !option) return
		return userQuestionExecute(input, value, option.label)
	}
	if (typeof value === "boolean") return userQuestionExecute(input, value)
}

export function resetStaleChat(me: Account) {
	let assistant = me.root.assistant
	if (
		!assistant?.submittedAt ||
		Date.now() - assistant.submittedAt.getTime() < 30 * 60_000
	)
		return
	assistant.$jazz.set("submittedAt", undefined)
	assistant.$jazz.set("abortRequestedAt", undefined)
}

export async function chat(
	me: Account,
	a: Extract<Action, { _tag: "Send" | "Answer" | "Clear" | "Stop" }>,
) {
	const { root } = me
	resetStaleChat(me)
	if (a._tag === "Stop") {
		if (root.assistant?.submittedAt)
			root.assistant.$jazz.set("abortRequestedAt", new Date())
		return
	}
	if (a._tag === "Clear") {
		if (root.assistant?.submittedAt)
			throw new Error("Stop the assistant first.")
		root.assistant?.$jazz.set("errorMessage", undefined)
		root.assistant?.stringifiedMessages.$jazz.splice(
			0,
			root.assistant.stringifiedMessages.length,
		)
		return
	}
	if (!navigator.onLine) throw new Error("Reconnect to send a message.")
	const assistant =
		root.assistant ?? Assistant.create({ version: 1, stringifiedMessages: [] })
	if (!root.assistant) root.$jazz.set("assistant", assistant)
	if (assistant.submittedAt)
		throw new Error("The assistant is still responding.")
	const history = assistant.stringifiedMessages
	async function send(msg: TillyUIMessage, index?: number) {
		if (index === undefined) history.$jazz.push(JSON.stringify(msg))
		else history.$jazz.set(index, JSON.stringify(msg))
		assistant.$jazz.set("abortRequestedAt", undefined)
		let submitted = new Date()
		assistant.$jazz.set("submittedAt", submitted)
		try {
			await me.$jazz.waitForAllCoValuesSync()
			if (assistant.submittedAt?.getTime() !== submitted.getTime()) return
			if (assistant.abortRequestedAt) {
				assistant.$jazz.set("submittedAt", undefined)
				assistant.$jazz.set("abortRequestedAt", undefined)
				return
			}
			const response = await fetch("/api/chat", { method: "POST" })
			if (!response.ok) throw new Error(await response.text())
			// The response holds the request worker open; Jazz delivers the tokens.
			void response.text().catch(() => undefined)
		} catch (error) {
			if (assistant.submittedAt?.getTime() === submitted.getTime())
				assistant.$jazz.set("submittedAt", undefined)
			throw error
		}
	}
	if (a._tag === "Send") {
		if (!a.text.trim()) return
		return send({
			id: crypto.randomUUID(),
			role: "user",
			parts: [{ type: "text", text: a.text }],
			metadata: {
				timestamp: Date.now(),
				locale: root.language ?? "en",
				userName: me.profile.name,
				timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
			},
		})
	}
	const messages = Array.from(history, parse)
	// A confirmation must target exactly one pending assistant call.
	let pending: ToolPart | undefined
	for (const msg of messages) {
		if (msg.role !== "assistant") continue
		for (const part of msg.parts) {
			if (part.type === "text" || part.toolCallId !== a.call) continue
			if (pending || part.state !== "input-available") return
			pending = part
		}
	}
	const add = createAddToolResult(messages, send)
	if (pending?.type === "tool-userQuestion") {
		const output = await answerQuestion(
			pending.input,
			a.value,
			root.language ?? "en",
		)
		if (!output) return
		return add({ toolCallId: a.call, output })
	}
	if (pending?.type === "tool-createPerson" && typeof a.value === "boolean")
		return add({
			toolCallId: a.call,
			output: a.value
				? await createPerson(me, pending.input)
				: { cancelled: true, reason: "Declined" },
		})
}
