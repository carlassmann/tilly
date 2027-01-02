import { Schema as S } from "effect"
import { UiSchema } from "effect/ui"

const text = S.String
const Kind = S.Literals(["person", "note", "reminder"])
export type Kind = typeof Kind.Type
const Unit = S.Literals(["", "day", "week", "month", "year"])
const RecordRef = { kind: Kind, id: text, personId: text }
const Fields = {
	name: text,
	content: text,
	date: text,
	unit: Unit,
	interval: text,
	pinned: S.Boolean,
	images: S.Array(text),
	removed: S.Array(text),
	attachments: S.Array(S.File),
}
export const Draft = S.Struct({ ...RecordRef, ...Fields })
export type Draft = typeof Draft.Type
export function blank(kind: Kind, personId: string, date: string): Draft {
	return {
		kind,
		id: "",
		personId,
		name: "",
		content: "",
		date,
		unit: "",
		interval: "1",
		pinned: false,
		images: [],
		removed: [],
		attachments: [],
	}
}
const Entry = S.Struct({
	...Draft.fields,
	shared: S.Boolean,
	updated: S.Number,
	created: S.optional(S.Number),
	deleted: S.Boolean,
	done: S.Boolean,
})
export type Entry = typeof Entry.Type
const Choice = S.Struct({ label: text, value: S.Union([text, S.Boolean]) })
const Line = S.Struct({
	user: S.Boolean,
	text,
	call: text,
	choices: S.Array(Choice),
})
export type Line = typeof Line.Type
export const Snapshot = S.Struct({
	account: text,
	profile: text,
	locale: S.Literals(["de", "en"]),
	entries: S.Array(Entry),
	signedIn: S.Boolean,
	localOnly: S.optional(S.Boolean),
	plus: S.Boolean,
	chat: S.Array(Line),
	generating: S.Boolean,
	chatError: text,
	time: text,
	timezone: text,
	devices: S.Array(
		S.Struct({ name: text, endpoint: text, enabled: S.Boolean }),
	),
})
export type Snapshot = typeof Snapshot.Type
const Filter = S.Literals(["active", "done", "deleted"])
const Route = S.Struct({
	page: S.Literals([
		"welcome",
		"people",
		"person",
		"notes",
		"reminders",
		"settings",
		"assistant",
		"tour",
		"invite",
		"missing",
	]),
	id: text,
	tab: Kind,
})
export type Route = typeof Route.Type
export function route(url: URL): Route {
	const [, app, page, id, extra] = url.pathname.replace(/\/+$/, "").split("/")
	const tab = url.searchParams.get("tab") === "reminders" ? "reminder" : "note"
	if (app === "app" && !extra) {
		if (page === "people" && id) return { page: "person", id, tab }
		if (!id) {
			switch (page) {
				case undefined:
					return { page: "welcome", id: "", tab }
				case "people":
				case "notes":
				case "reminders":
				case "settings":
				case "assistant":
				case "invite":
				case "tour":
					return { page, id: "", tab }
			}
		}
	}
	return { page: "missing", id: "", tab }
}

const ListEdit = S.Struct({ oldTag: text, name: text, selected: S.Array(text) })
export const Action = UiSchema.TaggedEnum({
	SaveList: { list: ListEdit },
	Billing: {},
	Save: { draft: Draft },
	Delete: { ...RecordRef, deleted: S.Boolean },
	Complete: { personId: text, id: text, done: S.Boolean },
	Pin: { personId: text, id: text, pinned: S.Boolean },
	Profile: {
		name: text,
		time: text,
		timezone: text,
		locale: Snapshot.fields.locale,
	},
	SignIn: {},
	SignUp: {},
	SignOut: {},
	Account: {},
	EnablePush: {},
	ToggleDevice: { endpoint: text },
	Invite: { id: text },
	Leave: { id: text },
	Accept: {},
	Send: { text },
	Answer: { call: text, value: Choice.fields.value },
	Stop: {},
	Clear: {},
	Upgrade: {},
	Export: {},
	Import: { file: S.File },
	Erase: {},
	Purge: RecordRef,
	Access: { id: text },
	Revoke: { id: text, group: text },
	TestPush: { endpoint: text },
	RemoveDevice: { endpoint: text },
})
export type Action = typeof Action.Type
const Access = S.Struct({ group: text, members: text })
export const Model = S.Struct({
	runId: S.Number,
	route: Route,
	data: S.NullOr(Snapshot),
	today: text,
	online: S.Boolean,
	updateReady: S.Boolean,
	query: text,
	filter: Filter,
	alphabetical: S.Boolean,
	expanded: text,
	draft: S.NullOr(Draft),
	busy: S.Boolean,
	error: text,
	notice: text,
	access: S.Array(Access),
	tag: text,
	list: S.NullOr(ListEdit),
	confirmation: text,
	confirm: S.NullOr(Action),
	prompt: text,
	profile: S.NullOr(
		S.Struct({
			name: text,
			time: text,
			timezone: text,
			locale: Snapshot.fields.locale,
		}),
	),
})
export type Model = typeof Model.Type
export function initial(
	location: Route,
	today: string,
	online: boolean,
): Model {
	return {
		runId: 0,
		route: location,
		data: null,
		today,
		online,
		updateReady: false,
		query: "",
		filter: "active",
		alphabetical: false,
		expanded: "",
		draft: null,
		busy: false,
		error: "",
		notice: "",
		access: [],
		tag: "",
		list: null,
		confirmation: "",
		confirm: null,
		prompt: "",
		profile: null,
	}
}
const outcomes = {
	Go: { to: text, replace: S.optional(S.Boolean) },
	Sharing: { access: S.Array(Access) },
	Saved: { notice: text },
	Failed: { error: text, written: S.optional(S.Boolean) },
}
export const Outcome = UiSchema.TaggedEnum(outcomes)
export const Message = UiSchema.TaggedEnum({
	...outcomes,
	Top: {},
	DismissLocal: {},
	Completed: { runId: S.Number, result: Outcome },
	Changed: { data: Snapshot },
	Navigated: { route: Route },
	Clock: { today: text, online: S.Boolean },
	UpdateReady: {},
	Search: { query: text },
	Filter: { filter: Filter },
	Sort: {},
	Tag: { tag: text },
	List: { list: S.NullOr(ListEdit) },
	Confirmation: { value: text },
	Expand: { id: text },
	Edit: { draft: S.NullOr(Draft) },
	Prompt: { text },
	Settings: { profile: Model.fields.profile },
	Confirm: { action: S.NullOr(Action) },
	Run: { action: Action },
})
export type Message = typeof Message.Type

export function update(m: Model, event: Message): Model {
	switch (event._tag) {
		case "Changed":
			return {
				...(m.data && m.data.account !== event.data.account
					? { ...initial(m.route, m.today, m.online), runId: m.runId + 1 }
					: m),
				data: event.data,
			}
		case "DismissLocal":
			return m.data ? { ...m, data: { ...m.data, localOnly: false } } : m
		case "Navigated":
			return {
				...initial(event.route, m.today, m.online),
				runId: m.runId + 1,
				data: m.data,
				updateReady: m.updateReady,
			}
		case "Clock":
			return { ...m, today: event.today, online: event.online }
		case "UpdateReady":
			return { ...m, updateReady: true }
		case "Search":
			return { ...m, query: event.query }
		case "Filter":
			return { ...m, filter: event.filter, expanded: "" }
		case "Sort":
			return { ...m, alphabetical: !m.alphabetical }
		case "Tag":
			return { ...m, tag: event.tag }
		case "List":
			return { ...m, list: event.list }
		case "Confirmation":
			return { ...m, confirmation: event.value }
		case "Completed":
			if (event.runId === m.runId) return update(m, event.result)
			return event.result._tag === "Failed"
				? { ...m, error: event.result.error }
				: m
		case "Sharing":
			return { ...m, busy: false, access: event.access }
		case "Expand":
			return { ...m, expanded: m.expanded === event.id ? "" : event.id }
		case "Edit":
			return {
				...m,
				draft: event.draft,
				error: m.draft && event.draft ? m.error : "",
				notice: "",
			}
		case "Prompt":
			return { ...m, prompt: event.text }
		case "Settings":
			return { ...m, profile: event.profile }
		case "Confirm":
			return { ...m, confirm: event.action, confirmation: "" }
		case "Run":
			return {
				...m,
				runId: m.runId + 1,
				busy: true,
				confirm: null,
				error: "",
				notice: "",
			}
		case "Saved":
			return {
				...m,
				busy: false,
				draft: null,
				profile: null,
				notice: event.notice,
				list: null,
				tag: m.list ? "" : m.tag,
				prompt: "",
				expanded: "",
			}
		case "Failed":
			return {
				...m,
				busy: false,
				error: event.error,
				draft: event.written ? null : m.draft,
			}
		case "Top":
		case "Go":
			return m
	}
}

export function visible(m: Model, kind: Kind) {
	const entries = m.data?.entries ?? []
	const q = m.query.trim().toLocaleLowerCase()
	const names = new Map(
		entries.filter(e => e.kind === "person" && !e.deleted).map(e => [e.id, e]),
	)
	return entries
		.filter(
			e =>
				e.kind === kind &&
				(kind === "person" || names.has(e.personId)) &&
				(m.route.page !== "person" || m.route.id === e.personId) &&
				(e.deleted ? "deleted" : e.done ? "done" : "active") === m.filter &&
				(!m.tag ||
					names
						.get(e.personId)
						?.content.toLowerCase()
						.split(/\s+/)
						.includes(m.tag)) &&
				`${e.name} ${e.content} ${names.get(e.personId)?.name ?? ""}`
					.toLocaleLowerCase()
					.includes(q),
		)
		.sort((a, b) => {
			if (kind === "person" && m.alphabetical)
				return a.name.localeCompare(b.name)
			if (kind === "reminder" && m.filter === "active")
				return a.date.localeCompare(b.date) || b.updated - a.updated
			return Number(b.pinned) - Number(a.pinned) || b.updated - a.updated
		})
}
