import { Effect, Layer } from "effect"
import { Command, Component } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import { Message, Model, initial, route, update } from "./model"
import { Execute, Navigate, browser, open, today } from "./runtime"
import { view } from "./view"
import { listPreferences } from "./list-preferences"
import { captureInstall } from "./pwa"
import "./style.css"

const dismissLocal = Command.make(
	"Dismiss local storage notice",
	{ args: {} },
	() =>
		Effect.sync(() => {
			sessionStorage.setItem("status.signedOut.dismissed", "1")
			return Message.Top()
		}),
)

export function mount(root: HTMLElement) {
	const program = Effect.gen(function* () {
		yield* captureInstall
		const runtime = yield* open
		const Tilly = Html.component({
			name: "Tilly",
			model: Model,
			message: Message,
		})
			.make({
				init: () =>
					initial(route(new URL(location.href)), today(), navigator.onLine),
				subscriptions: ({ model }) => [
					runtime.changes,
					browser,
					runtime.upgrades,
					listPreferences(model),
				],
				update: ($, event) => {
					if (event._tag === "DismissLocal")
						return $.evolve(update($.model, event)).run(dismissLocal.make({}))
					if (event._tag === "Completed" && event.runId === $.model.runId)
						event = event.result
					if (event._tag === "Go") {
						const { notice, undo } = event
						return $.run(
							Navigate.make({ to: event.to, replace: event.replace }).pipe(
								Command.map(result =>
									result._tag === "Navigated"
										? Message.Navigated({ route: result.route, notice, undo })
										: result,
								),
							),
						)
					}
					if (event._tag === "Run") {
						if (!$.model.data || ($.model.busy && event.action._tag !== "Stop"))
							return $
						let next = update($.model, event)
						return $.evolve(next).run(
							Execute.make({
								action: event.action,
								account: $.model.data.account,
							}).pipe(
								Command.map(result =>
									Message.Completed({ runId: next.runId, result }),
								),
							),
						)
					}
					return $.evolve(update($.model, event))
				},
				view,
			})
			.pipe(Component.provide(Layer.merge(Navigate.layer, runtime.commands)))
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
