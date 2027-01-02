import { Effect, Queue, Stream } from "effect"
import { Command, Component, Subscription } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import {
	Action,
	Model,
	Message,
	initial,
	update,
	blank,
	route,
	type Line,
} from "#app/client/model"
import { resolve, snapshot, write } from "#app/client/jazz"
import { view } from "#app/client/view"
import "#app/client/style.css"
import { createDemoWorld, showFrame } from "./demo-account"
import {
	demoFrameAt,
	demoSceneIds,
	demoStory,
	type DemoSceneId,
	type DemoChatEntry,
	type DemoScreen,
} from "./demo-script"
import {
	forwardWheel,
	parseStageMessage,
	phoneMessage,
	type PhoneMessage,
	type StageMessage,
} from "./demo-phone-protocol"

class DemoWrite extends Command.Service<DemoWrite>()("tilly/DemoWrite", {
	args: { action: Action },
	success: Message,
}) {}

// The frame has its own in-memory account. It never mounts the browser
// runtime, so it cannot reach Clerk, IndexedDB or the live assistant.
export function mountDemo(root: HTMLElement) {
	Effect.runFork(
		Effect.scoped(
			Effect.gen(function* () {
				const params = new URLSearchParams(location.search)
				const locale = params.get("lang") === "de" ? "de" : "en"
				document.documentElement.lang = locale
				const world = yield* Effect.promise(() => createDemoWorld(locale))
				const story = demoStory(locale)
				const date = new Date().toLocaleDateString("sv-SE")
				let account = yield* Effect.promise(() =>
					world.account.$jazz.ensureLoaded({ resolve }),
				)
				let chat: Line[] = []
				let notice = ""
				const line = (text: string, user = false): Line => ({
					user,
					text,
					choices: [],
					call: "",
				})
				function entry(item: DemoChatEntry) {
					switch (item.kind) {
						case "user":
							return line(item.text, true)
						case "assistant":
							return line(item.text)
						case "note":
							return line(`✓ ${story.notes[item.note].text}`)
						case "reminder":
							return line(`✓ ${story.reminders[item.reminder].text}`)
					}
				}
				function path(screen: DemoScreen) {
					return route(
						new URL(
							screen.kind === "person"
								? `/app/people/${world.personIds[screen.friend]}?tab=${screen.tab}`
								: `/app/${screen.kind}`,
							location.origin,
						),
					)
				}
				const state = () =>
					Message.Changed({ data: { ...snapshot(account, true, true), chat } })
				const post = (msg: PhoneMessage) =>
					parent.postMessage(phoneMessage(msg), location.origin)
				const frames = Subscription.make(
					"story",
					Stream.callback<Message>(queue =>
						Effect.callback<never>(() => {
							const emit = (msg: Message) => Queue.offerUnsafe(queue, msg)
							let scene = -1
							let driving = false
							let raf = 0
							function display({ sceneIndex, progress }: StageMessage) {
								if (
									!demoSceneIds[sceneIndex] ||
									(driving && sceneIndex === scene)
								)
									return
								driving = false
								scene = sceneIndex
								const frame = demoFrameAt(locale, scene, progress)
								showFrame(world, frame)
								chat = frame.chat.entries.map(entry)
								notice = frame.notification
									? [frame.notification.title, frame.notification.body].join(
											"\n",
										)
									: ""
								const target = path(frame.screen)
								emit(Message.Navigated({ route: target }))
								emit(state())
								if (frame.dialog)
									emit(
										Message.Edit({
											draft: {
												...blank(frame.dialog.kind, target.id, date),
												content: frame.dialog.text,
											},
										}),
									)
								if (frame.chat.draft)
									emit(Message.Prompt({ text: frame.chat.draft }))
								cancelAnimationFrame(raf)
								raf = requestAnimationFrame(() => {
									for (const row of root.querySelectorAll<HTMLElement>(
										"[data-reminder-id]",
									)) {
										const swipe = frame.swipe
										const front = row.querySelector<HTMLElement>(".front")
										if (!front) continue
										front.style.transform =
											swipe &&
											row.dataset.reminderId ===
												world.reminders[swipe.reminder].$jazz.id
												? `translateX(${swipe.amount * 100}%)`
												: ""
									}
									window.scrollTo(
										0,
										target.page === "assistant"
											? document.body.scrollHeight
											: 0,
									)
								})
							}
							function receive(e: MessageEvent) {
								if (e.origin !== location.origin || e.source !== parent) return
								const message = parseStageMessage(e.data)
								if (message) display(message)
							}
							const takeover = () => {
								driving = true
								post({ type: "visitor" })
							}
							const stop = world.account.$jazz.subscribe({ resolve }, me => {
								account = me
								emit(state())
							})
							const wheel = forwardWheel(window, deltaY =>
								post({ type: "scroll", deltaY }),
							)
							window.addEventListener("message", receive)
							window.addEventListener("pointerdown", takeover, true)
							window.addEventListener("keydown", takeover, true)
							display({
								locale,
								sceneIndex: Math.max(
									0,
									demoSceneIds.indexOf(params.get("scene") as DemoSceneId),
								),
								progress: Number(params.get("progress") ?? 1),
							})
							post({ type: "ready" })
							return Effect.sync(() => {
								stop()
								wheel()
								cancelAnimationFrame(raf)
								window.removeEventListener("message", receive)
								window.removeEventListener("pointerdown", takeover, true)
								window.removeEventListener("keydown", takeover, true)
							})
						}),
					),
				)
				const commands = DemoWrite.toLayer(
					Effect.succeed(({ action }) =>
						Effect.tryPromise(async () => {
							switch (action._tag) {
								case "Pin":
								case "Save":
								case "Complete":
								case "Delete": {
									const created = await write(account, action)
									return created
										? Message.Navigated({
												route: route(
													new URL(`/app/people/${created}`, location.origin),
												),
											})
										: Message.Saved({ notice: "" })
								}
								case "Send":
									chat = [
										...chat,
										line(action.text, true),
										line(
											locale === "de"
												? "Öffne Tilly für ein eigenes Gespräch."
												: "Open Tilly to start your own conversation.",
										),
									]
									return state()
								case "Clear":
									chat = []
									return state()
								default:
									return Message.Failed({
										error:
											locale === "de"
												? "Nur in der App verfügbar"
												: "Available in the app",
									})
							}
						}).pipe(
							Effect.catch(() =>
								Effect.succeed(Message.Failed({ error: "Demo unavailable" })),
							),
						),
					),
				)
				const Demo = Html.component({
					name: "TillyDemo",
					model: Model,
					message: Message,
				})
					.make({
						init: () => initial(path({ kind: "people" }), date, true),
						subscriptions: () => [frames],
						update: ($, event) => {
							if (event._tag === "Go")
								return $.evolve(
									update(
										$.model,
										Message.Navigated({
											route: route(new URL(event.to, location.origin)),
										}),
									),
								)
							if (event._tag === "Run")
								return $.evolve({ ...$.model, prompt: "", confirm: null }).run(
									DemoWrite.make({ action: event.action }),
								)
							return $.evolve(update($.model, event))
						},
						view: (h, m) => view(h, { ...m, notice }),
					})
					.pipe(Component.provide(commands))
				yield* BrowserHost.mountEffect(Demo, {}, root, { head: false })
				yield* Effect.never
			}),
		),
	)
}
