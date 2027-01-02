import { Effect, Layer } from "effect"
import { Command, Component } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import { Message, Model, initial, route, update } from "./model"
import { Attach, Execute, Navigate, browser, open, today } from "./runtime"
import { view } from "./view"
import "./style.css"

export function mount(root: HTMLElement) {
	const program = Effect.gen(function* () {
		const runtime = yield* open
		const Tilly = Html.component({
			name: "Tilly",
			model: Model,
			message: Message,
		})
			.make({
				init: () =>
					initial(route(new URL(location.href)), today(), navigator.onLine),
				subscriptions: () => [runtime.changes, browser, runtime.upgrades],
				update: ($, event) => {
					if (event._tag === "Navigated")
						return $.evolve(update($.model, event)).run(
							Command.interrupt(Execute),
						)
					if (event._tag === "Files")
						return $.evolve(update($.model, event)).run(
							Attach.make({ files: event.files }),
						)
					if (event._tag === "Go")
						return $.run(
							Navigate.make({ to: event.to, replace: event.replace }),
						)
					if (event._tag === "Run") {
						if (!$.model.data || ($.model.busy && event.action._tag !== "Stop"))
							return $
						return $.evolve(update($.model, event)).run(
							Execute.make({
								action: event.action,
								account: $.model.data.account,
							}),
						)
					}
					return $.evolve(update($.model, event))
				},
				view,
			})
			.pipe(
				Component.provide(
					Layer.mergeAll(Navigate.layer, runtime.commands, runtime.attach),
				),
			)
		yield* BrowserHost.mountEffect(Tilly, {}, root, { head: false })
		document.getElementById("splash")?.remove()
		yield* Effect.never
	})
	Effect.runFork(
		Effect.scoped(program).pipe(
			Effect.catchCause(cause =>
				Effect.sync(() => {
					console.error(cause)
					document.getElementById("splash")?.remove()
					const link = document.createElement("a")
					link.href = location.href
					link.textContent = "Tilly could not start. Try again."
					root.replaceChildren(link)
				}),
			),
		),
	)
}
