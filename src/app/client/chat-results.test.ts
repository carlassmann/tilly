import { expect, test } from "bun:test"
import { Effect } from "effect"
import { Html, HtmlServer } from "effect/ui/html"
import { answerQuestion, lines } from "./chat"
import { blank, initial, Message, Model, route } from "./model"
import { view } from "./view"
import { undoTarget } from "./tool-undo"

function output(tool: string, value: unknown) {
	return { type: `tool-${tool}`, state: "output-available", output: value }
}

function history(parts: unknown[], locale = "en") {
	return lines([JSON.stringify({ role: "assistant", parts })], locale)
}

test("Undo is offered only for complete tool results matching the current journal revision", () => {
	const updatedAt = "2027-01-03T10:00:00.000Z"
	const current = {
		personId: "ada",
		noteId: "n",
		content: "Hello",
		pinned: false,
		createdAt: updatedAt,
		updatedAt,
	}
	const [created, edited, missing, mismatched] = history([
		output("addNote", { current }),
		output("editNote", {
			current,
			previous: { ...current, content: "before" },
		}),
		output("editNote", { current }),
		output("editNote", { current, previous: { ...current, noteId: "other" } }),
	])
	const note = {
		...blank("note", "ada", ""),
		content: "Hello",
		id: "n",
		updated: Date.parse(updatedAt),
		deleted: false,
		done: false,
		shared: false,
	}
	expect([
		created.undo?.operation,
		edited.undo?.operation,
		missing.undo,
		mismatched.undo,
		undoTarget([note], created.undo!)?.id,
		undoTarget([{ ...note, updated: note.updated + 1 }], created.undo!),
		undoTarget([{ ...note, personId: "other" }], created.undo!),
	]).toMatchInlineSnapshot(`
	  [
	    "create",
	    "update",
	    undefined,
	    undefined,
	    "n",
	    undefined,
	    undefined,
	  ]
	`)
})

test("saved results stay in order and only pending calls have choices", () => {
	const chat = history([
		output("listPeople", { people: [{ id: "ada" }], searchQuery: "Ada" }),
		output("getPersonDetails", {
			personId: "ada",
			name: "Ada",
			notes: [{}],
			reminders: [],
		}),
		output("createPerson", { current: { personId: "bob", name: "Bob" } }),
		output("editNote", { current: { personId: "ada", content: "Met Bob" } }),
		output("deleteNote", { error: "Access denied" }),
		output("createPerson", { cancelled: true, reason: "Declined" }),
		output("userQuestion", {
			question: "When?",
			answer: "fri",
			answerLabel: "Friday",
		}),
		output("addReminder", { current: null }),
		{ type: "text", text: "Next" },
		{
			type: "tool-createPerson",
			state: "input-available",
			toolCallId: "create",
			input: { name: "Eve" },
		},
		{
			type: "tool-userQuestion",
			state: "input-available",
			toolCallId: "ask",
			input: {
				question: "When?",
				options: [{ label: "Friday", value: "fri" }],
			},
		},
	])
	expect(
		chat.map(line =>
			[
				line.result?.title,
				line.text,
				line.result?.people.join(","),
				line.call,
				line.choices.map(c => c.value).join(","),
			]
				.filter(Boolean)
				.join(" | "),
		),
	).toMatchInlineSnapshot(`
	  [
	    "People: 1 | Ada | ada",
	    "Ada | Notes: 1 · Reminders: 0 | ada",
	    "Person added | Bob | bob",
	    "Note updated | Met Bob | ada",
	    "Action failed | Access denied",
	    "Cancelled",
	    "When? | Friday",
	    "Next",
	    "Add Eve?  | create | true,false",
	    "When? | ask | fri,false",
	  ]
	`)
})

test("Cancel is distinct from a string option, a negative answer and a stale choice", async () => {
	const question = "Proceed?"
	const options = [{ label: "Later", value: "false" }]
	const input = { question, options }
	const choices = history(
		[
			{
				type: "tool-userQuestion",
				state: "input-available",
				toolCallId: "ask",
				input,
			},
		],
		"de",
	)[0].choices
	const replies = await Promise.all([
		...choices.map(c => answerQuestion(input, c.value, "de")),
		answerQuestion({ question }, false, "en"),
		answerQuestion({ question, options: [] }, false, "en"),
		answerQuestion(input, "stale", "en"),
		answerQuestion(input, true, "en"),
		answerQuestion({ question }, "yes", "en"),
	])
	expect({
		choices,
		replies: replies.map(r =>
			r && "answer" in r ? [r.answer, r.answerLabel] : r,
		),
	}).toMatchInlineSnapshot(`
	  {
	    "choices": [
	      {
	        "label": "Later",
	        "value": "false",
	      },
	      {
	        "label": "Abbrechen",
	        "value": false,
	      },
	    ],
	    "replies": [
	      [
	        "false",
	        "Later",
	      ],
	      {
	        "cancelled": true,
	        "reason": "Benutzer hat die Frage abgebrochen",
	      },
	      [
	        false,
	        undefined,
	      ],
	      {
	        "cancelled": true,
	        "reason": "User cancelled the question",
	      },
	      undefined,
	      undefined,
	      undefined,
	    ],
	  }
	`)
})

test("result cards link to active people and render saved content as text", async () => {
	const chat = history(
		[
			output("addReminder", {
				current: { personId: "ada", text: "**Call**", dueAtDate: "2027-01-03" },
			}),
			output("listNotes", {
				notes: [{ person: { id: "ada" } }, { person: { id: "gone" } }],
			}),
		],
		"de",
	)
	const model = {
		...initial(
			route(new URL("https://example.com/app/assistant")),
			"2027-01-02",
			true,
		),
		data: {
			account: "me",
			profile: "",
			locale: "de" as const,
			signedIn: true,
			plus: true,
			chat,
			chatError: "",
			generating: false,
			devices: [],
			time: "",
			timezone: "",
			entries: ["ada", "gone"].map(id => ({
				...blank("person", id, ""),
				id,
				name: id,
				done: false,
				shared: false,
				deleted: id === "gone",
				updated: 1,
			})),
		},
	}
	const component = Html.component({
		name: "Test",
		model: Model,
		message: Message,
	}).make({ init: () => model, update: $ => $.model, view })
	const { html } = await Effect.runPromise(
		HtmlServer.renderToHtml(component, {}),
	)
	expect(html.match(/<div class="chat-result">.*?<\/div>/g))
		.toMatchInlineSnapshot(`
	  [
	    "<div class="chat-result"><strong>Erinnerung hinzugefügt</strong><p>2027-01-03 · **Call**</p><a href="/app/people/ada?tab=reminders">ada</a></div>",
	    "<div class="chat-result"><strong>Notizen: 2</strong><a href="/app/people/ada">ada</a></div>",
	  ]
	`)
})
