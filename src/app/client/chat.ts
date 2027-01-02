import { Assistant } from "#shared/schema/user"
import type { TillyUIMessage } from "#shared/tools/tools"
import { createPerson } from "#shared/tools/person-create"
import { userQuestionExecute } from "#shared/tools/user-question"
import { createAddToolResult } from "../features/assistant/lib/add-tool-result"
import type { Account } from "./jazz"
import type { Action, Line } from "./model"

function parse(raw: string): TillyUIMessage {
	return JSON.parse(raw)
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
			for (const p of msg.parts) {
				if (p.type === "text")
					result.push({
						user: msg.role === "user",
						text: p.text,
						call: "",
						choices: [],
					})
				if (p.type === "tool-createPerson" && p.state === "input-available")
					result.push({
						user: false,
						text: `${locale === "de" ? "Hinzufügen" : "Add"} ${p.input.name}? ${p.input.summary ?? ""}`,
						call: p.toolCallId,
						choices: yesNo,
					})
				if (p.type === "tool-userQuestion" && p.state === "input-available")
					result.push({
						user: false,
						text: p.input.question,
						call: p.toolCallId,
						choices: p.input.options?.length ? p.input.options : yesNo,
					})
			}
		} catch {
			continue
		}
	}
	return result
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
	for (const msg of messages) {
		for (const part of msg.parts) {
			if (
				!("toolCallId" in part) ||
				part.toolCallId !== a.call ||
				part.state !== "input-available"
			)
				continue
			const add = createAddToolResult(messages, send)
			if (part.type === "tool-userQuestion")
				return add({
					toolCallId: a.call,
					output: await userQuestionExecute(
						part.input,
						a.value,
						part.input.options?.find(o => o.value === a.value)?.label,
					),
				})
			if (part.type === "tool-createPerson")
				return add({
					toolCallId: a.call,
					output:
						a.value === true
							? await createPerson(me, part.input)
							: { cancelled: true, reason: "Declined" },
				})
		}
	}
}
