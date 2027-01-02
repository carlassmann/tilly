import { test, expect } from "bun:test"
import { Effect } from "effect"
import { Html, HtmlServer } from "effect/ui/html"
import { createAccount } from "#shared/tools/test-helpers"
import { snapshot, resolve } from "./jazz"
import { chat } from "./chat"
import { Action, Message, Model, initial, route, update } from "./model"
import { view } from "./view"

test("an interrupted generation can be cleared after thirty minutes", async () => {
	let owner = await createAccount({ isCurrentActive: true })
	let me = await owner.$jazz.ensureLoaded({ resolve })
	let a = me.root.assistant!
	a.$jazz.set("submittedAt", new Date(Date.now() - 31 * 60000))
	await chat(me, Action.Stop())
	await chat(me, Action.Clear())
	expect({
		submitted: a.submittedAt,
		abort: a.abortRequestedAt,
	}).toMatchInlineSnapshot(`
	  {
	    "abort": undefined,
	    "submitted": undefined,
	  }
	`)
})
test("assistant formats Markdown without fetching remote images", async () => {
	let owner = await createAccount({ isCurrentActive: true })
	let data = snapshot(await owner.$jazz.ensureLoaded({ resolve }), true, true)
	let model = update(
		initial(
			route(new URL("https://example.com/app/assistant")),
			"2027-01-01",
			true,
		),
		Message.Changed({
			data: {
				...data,
				chat: [
					{
						user: false,
						text: "**Hello** ![photo](https://example.com/pixel)",
						call: "",
						choices: [],
					},
				],
			},
		}),
	)
	let component = Html.component({
		name: "Test",
		model: Model,
		message: Message,
	}).make({ init: () => model, update: $ => $.model, view })
	let { html } = await Effect.runPromise(HtmlServer.renderToHtml(component, {}))
	expect(
		html.match(/<div class="markdown">.*?<\/div>/)?.[0],
	).toMatchInlineSnapshot(
		`"<div class="markdown"><p><strong>Hello</strong> <span>photo</span></p></div>"`,
	)
})
