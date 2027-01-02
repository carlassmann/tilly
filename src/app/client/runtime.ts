import { Clerk } from "@clerk/clerk-js/no-rhc"
import {
	PUBLIC_CLERK_ACCOUNTS_URL,
	PUBLIC_CLERK_PUBLISHABLE_KEY,
	PUBLIC_JAZZ_SYNC_SERVER,
	PUBLIC_ENABLE_PAYWALL,
} from "#shared/public-env"
import { Effect, Fiber, Queue, Stream, Schema } from "effect"
import { Command, Subscription } from "effect/ui"
import {
	JazzClerkAuth,
	generateAuthToken,
	isClerkCredentials,
} from "jazz-tools"
import { pushRequest } from "../lib/api-client"
import { download, purge, restoreBackup } from "./backup"
import { JazzBrowserContextManager } from "jazz-tools/browser"

import { UserAccount } from "#shared/schema/user"
import { getOrRestoreInviteData } from "../features/people/lib/invite"
import {
	acceptPersonInvite,
	createPersonInviteLink,
	getInviteGroupsWithMembers,
	getPendingInviteGroups,
	removeInviteGroup,
} from "../features/people/lib/person-sharing"
import {
	registerNotificationSettings,
	notificationSettingsQuery,
} from "../lib/register-notifications"
import {
	requestNotificationPermission,
	subscribeToPushNotifications,
} from "../features/settings/lib/push-notifications"
import { syncRemindersToServiceWorker } from "../lib/service-worker"
import { Action, Message, Outcome, route } from "./model"
import {
	type Account,
	resolve,
	snapshot,
	write,
	saveList,
	StorageUnconfirmed,
} from "./jazz"
import { hasPlusFlag } from "#shared/lib/plus-flag"
import { chat, resetStaleChat } from "./chat"
import { cleanupAccount } from "../lib/cleanup"
import { installGuide } from "./guide"
import { findLatestFutureDate } from "../lib/reminder-utils"
import { isPersonAdmin } from "#shared/lib/person-utils"
import { removeCoListRefsById } from "#shared/lib/co-list-utils"

export function today(timeZone?: string) {
	return new Date().toLocaleDateString("sv-SE", { timeZone })
}
function visit(path: string, replace = false) {
	history[replace ? "replaceState" : "pushState"](null, "", path)
	window.scrollTo(0, 0)
	return Message.Navigated({ route: route(new URL(location.href)) })
}
export class Navigate extends Command.Service<Navigate>()("tilly/Navigate", {
	args: { to: Schema.String, replace: Schema.optional(Schema.Boolean) },
	success: Message,
}) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ to, replace }) =>
			Effect.sync(() => {
				if (!replace && to === location.pathname + location.search) {
					window.scrollTo({
						top: 0,
						behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
							? "instant"
							: "smooth",
					})
					return Message.Top()
				}
				if (to === "/app/people") localStorage.setItem("tilly:started", "1")
				return visit(to, replace)
			}),
		),
	)
}
export class Execute extends Command.Service<Execute>()("tilly/Execute", {
	args: { action: Action, account: Schema.String },
	success: Outcome,
}) {}

function events(
	key: string,
	listen: (emit: (msg: Message) => void) => () => void,
) {
	return Subscription.make(
		key,
		Stream.callback<Message>(queue =>
			Effect.callback<never>(() => {
				const unsubscribe = listen(msg => Queue.offerUnsafe(queue, msg))
				return Effect.sync(unsubscribe)
			}),
		),
	)
}
export const browser = events("browser", emit => {
	const navigate = () =>
		emit(Message.Navigated({ route: route(new URL(location.href)) }))
	const clock = () =>
		emit(Message.Clock({ today: today(), online: navigator.onLine }))
	const timer = setInterval(clock, 60000)
	window.addEventListener("popstate", navigate)
	window.addEventListener("online", clock)
	window.addEventListener("offline", clock)
	document.addEventListener("visibilitychange", clock)
	return () => {
		clearInterval(timer)
		window.removeEventListener("popstate", navigate)
		window.removeEventListener("online", clock)
		window.removeEventListener("offline", clock)
		document.removeEventListener("visibilitychange", clock)
	}
})

export const open = Effect.gen(function* () {
	const manager = new JazzBrowserContextManager<typeof UserAccount>()
	const clerk = new Clerk(PUBLIC_CLERK_PUBLISHABLE_KEY)
	const peer = PUBLIC_JAZZ_SYNC_SERVER
	if (!isPeer(peer)) throw new Error("Invalid Jazz sync URL")
	const loading = yield* Effect.tryPromise(() => clerk.load()).pipe(
		Effect.forkScoped,
	)
	// A hosted sign-in must resolve the returning identity before allowing edits.
	// Ordinary launches can open the local account while Clerk connects.
	const url = new URL(location.href)
	if (url.searchParams.has("signed-in")) {
		yield* Fiber.join(loading)
		yield* Effect.promise(() => JazzClerkAuth.initializeAuth(clerk))
		url.searchParams.delete("signed-in")
		history.replaceState(null, "", url)
	}
	yield* Effect.acquireRelease(
		Effect.promise(() =>
			manager.createContext({
				AccountSchema: UserAccount,
				sync: { peer, when: "signedUp" },
			}),
		),
		() => Effect.sync(manager.done),
	)
	const context = manager.getCurrentValue()
	if (!context || !("me" in context)) throw new Error("Could not open Jazz")
	const auth = new JazzClerkAuth(
		context.authenticate,
		context.logOut,
		manager.getAuthSecretStorage(),
	)
	yield* Effect.acquireRelease(
		Effect.sync(() => manager.subscribe(() => location.reload())),
		stop => Effect.sync(() => stop?.()),
	)
	if (
		route(new URL(location.href)).page === "welcome" &&
		(localStorage.getItem("tilly:started") ||
			(yield* Effect.promise(legacyTourSkipped)))
	)
		visit("/app/people", true)
	let current: Account | undefined
	let connected = false
	let refreshAuth = () => {}
	yield* Effect.gen(function* () {
		yield* Fiber.join(loading)
		const target = clerk.user?.unsafeMetadata
		if (
			isClerkCredentials(target) &&
			target.jazzAccountID !== context.me.$jazz.id
		) {
			yield* Effect.promise(() => JazzClerkAuth.initializeAuth(clerk))
			location.reload()
			return
		}
		yield* Effect.acquireRelease(
			Effect.sync(() => auth.registerListener(clerk)),
			stop => Effect.sync(() => stop?.()),
		)
		connected = true
		refreshAuth()
	}).pipe(
		Effect.catch(() => Effect.void),
		Effect.forkScoped,
	)
	const plus = () =>
		!PUBLIC_ENABLE_PAYWALL ||
		hasPlusFlag(clerk.user?.publicMetadata) ||
		!!clerk.session?.checkAuthorization({ plan: "plus" })
	let update = async () => {}
	const changes = events("jazz", emit => {
		let cleaned = false
		let registered = false
		let previous = ""
		const publish = (me: Account) => {
			current = me
			resetStaleChat(me)
			const data = snapshot(me, connected && !!clerk.user, plus())
			installGuide(data.locale)
			if (!cleaned) {
				cleaned = true
				void cleanupAccount(me).catch(error =>
					console.warn("Cleanup failed", error),
				)
			}
			emit(
				Message.Changed({
					data: {
						...data,
						localOnly:
							connected &&
							!clerk.user &&
							sessionStorage.getItem("status.signedOut.dismissed") !== "1",
					},
				}),
			)
			const assistant = me.root.assistant
			if (
				location.pathname === "/app/assistant" &&
				document.visibilityState === "visible" &&
				assistant?.notificationCheckId &&
				assistant.notificationAcknowledgedId !== assistant.notificationCheckId
			)
				assistant.$jazz.set(
					"notificationAcknowledgedId",
					assistant.notificationCheckId,
				)
			const people = new Set(
				data.entries
					.filter(e => e.kind === "person" && !e.deleted)
					.map(e => e.id),
			)
			const reminders = data.entries
				.filter(
					e =>
						e.kind === "reminder" &&
						people.has(e.personId) &&
						!e.done &&
						!e.deleted,
				)
				.map(e => ({
					id: e.id,
					dueAtDate: e.date,
					deleted: e.deleted,
					done: e.done,
				}))
			const date = today(data.timezone)
			const key = JSON.stringify([date, reminders])
			if (previous !== key) {
				previous = key
				syncRemindersToServiceWorker(data.account, reminders, date)
				const settings = me.root.notificationSettings
				const latest = findLatestFutureDate(reminders, date)
				if (settings && settings.latestReminderDueDate !== latest)
					settings.$jazz.set("latestReminderDueDate", latest)
			}
			if (!registered && data.signedIn && navigator.onLine) {
				registered = true
				void register(me).catch(error =>
					console.warn("Push registration failed", error),
				)
			}
		}
		const stop = UserAccount.subscribe(
			context.me.$jazz.id,
			{ resolve, loadAs: context.me },
			publish,
		)
		const refresh = () => {
			if (current) publish(current)
		}
		refreshAuth = refresh
		const stale = setInterval(() => {
			if (current) resetStaleChat(current)
		}, 60000)
		const syncAfterInstall = () => {
			previous = ""
			refresh()
		}
		navigator.serviceWorker?.addEventListener(
			"controllerchange",
			syncAfterInstall,
		)
		window.addEventListener("online", refresh)
		document.addEventListener("visibilitychange", refresh)
		return () => {
			clearInterval(stale)
			refreshAuth = () => {}
			navigator.serviceWorker?.removeEventListener(
				"controllerchange",
				syncAfterInstall,
			)
			window.removeEventListener("online", refresh)
			document.removeEventListener("visibilitychange", refresh)
			stop()
			current = undefined
		}
	})
	const upgrades = events("updates", emit => {
		if (!import.meta.env.PROD || !("serviceWorker" in navigator))
			return () => {}
		const abort = new AbortController()
		const { signal } = abort
		const sw = navigator.serviceWorker
		void sw
			.register("/sw.js")
			.then(registration => {
				if (signal.aborted) return
				const ready = () => {
					if (registration.waiting && sw.controller) emit(Message.UpdateReady())
				}
				const watch = () =>
					registration.installing?.addEventListener("statechange", ready, {
						signal,
					})
				registration.addEventListener("updatefound", watch, { signal })
				watch()
				ready()
				update = async () => {
					sw.addEventListener("controllerchange", () => location.reload(), {
						once: true,
						signal,
					})
					registration.waiting?.postMessage({ type: "SKIP_WAITING" })
				}
			})
			.catch(error => console.error("Offline installation failed", error))
		return () => abort.abort()
	})
	const commands = Execute.toLayer(
		Effect.succeed(({ action, account }) =>
			Effect.tryPromise(async () => {
				const me = current
				if (!me || me.$jazz.id !== account) throw new Error("Account changed")
				const { root } = me
				const settings = root.notificationSettings
				let notice = ""
				switch (action._tag) {
					case "SaveList":
						await saveList(me, action.list)
						break
					case "Billing":
						location.assign(`${PUBLIC_CLERK_ACCOUNTS_URL}/user/billing`)
						break
					case "Save":
					case "Delete":
					case "Pin":
					case "Complete": {
						const created = await write(me, action)
						if (created) return Message.Go({ to: `/app/people/${created}` })
						notice = root.language === "de" ? "Gespeichert" : "Saved"
						break
					}
					case "Profile":
						Intl.DateTimeFormat("en", { timeZone: action.timezone })
						me.profile.$jazz.set("name", action.name)
						root.$jazz.set("language", action.locale)
						settings?.$jazz.set("language", action.locale)
						settings?.$jazz.set("notificationTime", action.time)
						settings?.$jazz.set("timezone", action.timezone)
						break
					case "SignUp":
					case "SignIn": {
						if (!connected)
							throw new Error(
								navigator.onLine
									? "Sign-in is still connecting. Try again shortly."
									: "Reload when online to sign in.",
							)
						if (location.pathname === "/app/invite") getOrRestoreInviteData()
						const redirect =
							location.origin +
							(location.pathname === "/app/invite"
								? "/app/invite?signed-in"
								: "/app/people?signed-in")
						const options = {
							signInForceRedirectUrl: redirect,
							signUpForceRedirectUrl: redirect,
						}
						if (action._tag === "SignUp") await clerk.redirectToSignUp(options)
						else await clerk.redirectToSignIn(options)
						break
					}
					case "SignOut":
						await clerk.signOut({ redirectUrl: "/app" })
						break
					case "Account":
						location.assign(`${PUBLIC_CLERK_ACCOUNTS_URL}/user`)
						break
					case "EnablePush": {
						if (
							!settings ||
							(await requestNotificationPermission()) !== "granted"
						)
							throw new Error("Notifications are unavailable.")
						const device = await subscribeToPushNotifications()
						settings.$jazz.set("pushDevices", [
							...settings.pushDevices.filter(
								d => d.endpoint !== device.endpoint,
							),
							{
								...device,
								isEnabled: true,
								deviceName: navigator.platform || "Browser",
							},
						])
						await register(me)
						break
					}
					case "ToggleDevice":
						settings?.$jazz.set(
							"pushDevices",
							settings.pushDevices.map(d =>
								d.endpoint === action.endpoint
									? { ...d, isEnabled: !d.isEnabled }
									: d,
							),
						)
						break
					case "TestPush": {
						const response = await pushRequest(generateAuthToken(me), {
							endpoint: action.endpoint,
						})
						if (!response.ok) throw new Error(await response.text())
						break
					}
					case "RemoveDevice":
						settings?.$jazz.set(
							"pushDevices",
							settings.pushDevices.filter(d => d.endpoint !== action.endpoint),
						)
						break
					case "Erase":
					case "Purge":
						await purge(me, action)
						if (action._tag === "Purge" && action.kind === "person")
							return Message.Go({ to: "/app/people", replace: true })
						break
					case "Import":
						await restoreBackup(me, JSON.parse(await action.file.text()))
						return Message.Go({ to: "/app/people" })
					case "Export":
						await download(me)
						break
					case "Leave": {
						const person = [
							...root.people,
							...(root.inactivePeople ?? []),
						].find(p => p.$isLoaded && p.$jazz.id === action.id)
						if (!person?.$isLoaded || isPersonAdmin(person))
							throw new Error("Not a shared person")
						removeCoListRefsById(root.people, action.id)
						removeCoListRefsById(root.inactivePeople, action.id)
						return Message.Go({ to: "/app/people", replace: true })
					}
					case "Revoke":
					case "Access": {
						const p = root.people.find(
							p => p.$isLoaded && p.$jazz.id === action.id,
						)
						if (!p?.$isLoaded) throw new Error("Person unavailable")
						if (action._tag === "Revoke") removeInviteGroup(p, action.group)
						const groups = await getInviteGroupsWithMembers(p)
						return Message.Sharing({
							access: [
								...groups.map(g => ({
									group: g.groupId,
									members: g.members.map(m => m.name).join(", "),
								})),
								...getPendingInviteGroups(p).map(g => ({
									group: g.groupId,
									members: g.createdAt.toLocaleDateString(),
								})),
							],
						})
					}
					case "Invite": {
						const p = root.people.find(
							p => p.$isLoaded && p.$jazz.id === action.id,
						)
						if (!p?.$isLoaded || !clerk.user)
							throw new Error("Sign in to share.")
						notice = await createPersonInviteLink(p, account)
						break
					}
					case "Accept": {
						const invite = getOrRestoreInviteData()
						if (!invite || !clerk.user) throw new Error("Invalid invitation")
						const result = await acceptPersonInvite(me, invite)
						localStorage.removeItem("tilly:pending-invite")
						if (result.status === "revoked")
							throw new Error("Invitation revoked")
						return Message.Go({
							to: `/app/people/${invite.personId}`,
							replace: true,
						})
					}
					case "Send":
					case "Answer":
					case "Stop":
					case "Clear":
						await chat(me, action)
						break
					case "Upgrade":
						await update()
						break
				}
				return Message.Saved({ notice })
			}).pipe(
				Effect.catch(e =>
					Effect.succeed(
						Message.Failed({
							written: e.cause instanceof StorageUnconfirmed,
							error:
								e.cause instanceof Error ? e.cause.message : String(e.cause),
						}),
					),
				),
			),
		),
	)
	return { changes, commands, upgrades }
})

function isPeer(value: string): value is `ws://${string}` | `wss://${string}` {
	return /^wss?:\/\//.test(value)
}
async function register(me: Account) {
	await registerNotificationSettings(
		await me.$jazz.ensureLoaded({ resolve: notificationSettingsQuery }),
	)
}

// Read the previous app’s IndexedDB flag only on a first visit to /app.
function legacyTourSkipped() {
	return new Promise<boolean>(resolve => {
		const open = indexedDB.open("keyval-store")
		open.onupgradeneeded = () => open.transaction?.abort()
		open.onerror = open.onblocked = () => resolve(false)
		open.onsuccess = () => {
			const db = open.result
			if (!db.objectStoreNames.contains("keyval")) {
				db.close()
				resolve(false)
				return
			}
			const read = db
				.transaction("keyval")
				.objectStore("keyval")
				.get("tilly-tour-store")
			read.onsuccess = () => resolve(!!read.result?.state?.tourSkipped)
			read.onerror = () => resolve(false)
			db.close()
		}
	})
}
