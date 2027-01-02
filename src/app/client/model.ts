import { Schema as S } from "effect"
import { UiSchema } from "effect/ui"
import { ToolUndo } from "./tool-undo"
import { parseInviteHash } from "../features/people/lib/invite"
import { extractHashtags } from "../features/people/lib/list-utilities"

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
	crop: S.optional(S.File),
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
	deletedAt: S.optional(S.Number),
	deleted: S.Boolean,
	done: S.Boolean,
})
export type Entry = typeof Entry.Type
const Choice = S.Struct({ label: text, value: S.Union([text, S.Boolean]) })
const Line = S.Struct({
	undo: S.optional(ToolUndo),
	user: S.Boolean,
	text,
	call: text,
	choices: S.Array(Choice),
	result: S.optional(
		S.Struct({ title: text, people: S.Array(text), reminders: S.Boolean }),
	),
})
export type Line = typeof Line.Type
export const Snapshot = S.Struct({
	loading: S.optional(S.Boolean),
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
const listFilter = { filter: Filter, tag: text }
export const ListPreferences = S.Struct({
	people: S.Struct({ ...listFilter, alphabetical: S.Boolean }),
	notes: S.Struct(listFilter),
	reminders: S.Struct(listFilter),
})
type ListPreferences = typeof ListPreferences.Type
const defaults: ListPreferences = {
	people: { filter: "active", tag: "", alphabetical: false },
	notes: { filter: "active", tag: "" },
	reminders: { filter: "active", tag: "" },
}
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
	step: S.optional(S.Number),
	validInvite: S.optional(S.Boolean),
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
					return { page, id: "", tab }
				case "invite":
					return { page, id: "", tab, validInvite: !!parseInviteHash(url.hash) }
				case "tour":
					return {
						page,
						id: url.searchParams.get("person") ?? "",
						tab,
						step: Number(url.searchParams.get("step") ?? 1),
					}
			}
		}
	}
	return { page: "missing", id: "", tab }
}

const ListEdit = S.Struct({
	oldTag: text,
	name: text,
	selected: S.Array(text),
	search: S.optional(text),
})
export const Action = UiSchema.TaggedEnum({
	UndoTool: { change: ToolUndo },
	SaveList: { list: ListEdit },
	Billing: {},
	Save: {
		draft: Draft,
		expected: S.optional(S.Struct({ name: text, content: text })),
	},
	Delete: { ...RecordRef, deleted: S.Boolean },
	Complete: {
		personId: text,
		id: text,
		done: S.Boolean,
		undo: S.optional(S.Struct({ previous: text, next: text })),
	},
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
const Access = S.Struct({
	group: text,
	members: text,
	pending: S.optional(S.Boolean),
})
const ListWindow = S.Struct({
	ranges: S.Array(
		S.Struct({ start: S.Number, end: S.Number, before: S.Number }),
	),
	after: S.Number,
})
const PersonPanel = S.Literals(["actions", "lists", "sharing"])
const Feedback = { notice: S.optional(text), undo: S.optional(Action) }
export const Model = S.Struct({
	personPanel: S.optional(PersonPanel),
	accessLoaded: S.optional(S.Boolean),
	listWindow: S.NullOr(ListWindow),
	runId: S.Number,
	route: Route,
	data: S.NullOr(Snapshot),
	today: text,
	online: S.Boolean,
	updateReady: S.Boolean,
	query: text,
	queries: S.Struct({ people: text, notes: text, reminders: text }),
	preferences: ListPreferences,
	preferencesLoaded: S.Boolean,
	otherTabFilter: Filter,
	filter: Filter,
	alphabetical: S.Boolean,
	expanded: text,
	draft: S.NullOr(Draft),
	busy: S.Boolean,
	error: text,
	notice: text,
	undo: S.optional(Action),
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
		listWindow: null,
		route: location,
		data: null,
		today,
		online,
		updateReady: false,
		query: "",
		queries: { people: "", notes: "", reminders: "" },
		preferences: defaults,
		preferencesLoaded: false,
		otherTabFilter: "active",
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
	Go: { to: text, replace: S.optional(S.Boolean), ...Feedback },
	Sharing: { access: S.Array(Access) },
	Saved: {
		notice: text,
		undo: S.optional(Action),
		profileSaved: S.optional(S.Boolean),
		savedTag: S.optional(text),
	},
	Failed: { error: text, written: S.optional(S.Boolean) },
}
export const Outcome = UiSchema.TaggedEnum(outcomes)
export const Message = UiSchema.TaggedEnum({
	ListWindow: { listWindow: ListWindow },
	...outcomes,
	Top: {},
	DismissLocal: {},
	DismissNotice: {},
	Completed: { runId: S.Number, result: Outcome },
	Changed: { data: Snapshot },
	Navigated: { route: Route, ...Feedback },
	PersonPanel: { panel: PersonPanel },
	PreferencesLoaded: { account: text, preferences: S.NullOr(ListPreferences) },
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

function globalList({ page }: Route) {
	return page === "people" || page === "notes" || page === "reminders"
		? page
		: undefined
}

// The active toolbar owns the current values. Keep the other screens' values
// across navigation, and leave search text out of browser storage.
export function listSettings(m: Model): ListPreferences {
	const page = globalList(m.route)
	if (!page) return m.preferences
	const { filter, tag, alphabetical } = m
	return {
		...m.preferences,
		[page]: page === "people" ? { filter, tag, alphabetical } : { filter, tag },
	}
}

export function update(m: Model, event: Message): Model {
	switch (event._tag) {
		case "ListWindow":
			return { ...m, listWindow: event.listWindow }
		case "Changed":
			return {
				...(m.data && m.data.account !== event.data.account
					? { ...initial(m.route, m.today, m.online), runId: m.runId + 1 }
					: m),
				data: event.data,
				error:
					!event.data.loading && (m.data?.loading || !m.data) ? "" : m.error,
			}
		case "DismissLocal":
			return m.data ? { ...m, data: { ...m.data, localOnly: false } } : m
		case "DismissNotice":
			return { ...m, notice: "", undo: undefined }
		case "PreferencesLoaded": {
			if (m.data?.account !== event.account || m.preferencesLoaded) return m
			const preferences = event.preferences ?? listSettings(m)
			const page = globalList(m.route)
			return {
				...m,
				preferences,
				preferencesLoaded: true,
				...(page && preferences[page]),
			}
		}
		case "Navigated": {
			const from = globalList(m.route)
			const to = globalList(event.route)
			const preferences = listSettings(m)
			const createdPerson =
				m.busy &&
				m.draft?.kind === "person" &&
				!m.draft.id &&
				event.route.page === "person"
			const queries = from
				? { ...m.queries, [from]: createdPerson ? "" : m.query }
				: m.queries
			const samePerson =
				m.route.page === "person" &&
				event.route.page === "person" &&
				m.route.id === event.route.id
			const switchTabs = m.route.tab !== event.route.tab
			return {
				...initial(event.route, m.today, m.online),
				notice: event.notice ?? "",
				undo: event.undo,
				preferences,
				preferencesLoaded: m.preferencesLoaded,
				queries,
				...(to && { ...preferences[to], query: queries[to] }),
				...(samePerson && {
					query: m.query,
					filter: switchTabs ? m.otherTabFilter : m.filter,
					otherTabFilter: switchTabs ? m.filter : m.otherTabFilter,
				}),
				runId: m.runId + 1,
				data: m.data,
				updateReady: m.updateReady,
			}
		}
		case "Clock":
			return { ...m, today: event.today, online: event.online }
		case "UpdateReady":
			return { ...m, updateReady: true }
		case "Search":
			return { ...m, query: event.query }
		case "Filter":
			return {
				...m,
				filter: event.filter,
				expanded: m.route.page === "people" ? "" : m.expanded,
			}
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
			return { ...m, busy: false, access: event.access, accessLoaded: true }
		case "PersonPanel":
			return { ...m, personPanel: event.panel, notice: "", error: "" }
		case "Expand":
			return {
				...m,
				personPanel: undefined,
				expanded: m.expanded === event.id ? "" : event.id,
			}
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
			return {
				...m,
				expanded:
					event.action?._tag === "Delete" || event.action?._tag === "Leave"
						? ""
						: m.expanded,
				confirm: event.action,
				confirmation: "",
			}
		case "Run":
			return {
				...m,
				...(event.action._tag === "Access" && {
					personPanel: "sharing" as const,
					accessLoaded: false,
					access: [],
				}),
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
				profile: event.profileSaved ? null : m.profile,
				query:
					m.route.page === "person" && m.draft && !m.draft.id ? "" : m.query,
				notice: event.notice,
				undo: event.undo,
				list: null,
				tag: m.route.page === "person" ? m.tag : (event.savedTag ?? m.tag),
				prompt: "",
				expanded:
					m.route.page === "people" ||
					(m.route.page === "person" &&
						m.route.id === m.expanded &&
						!m.personPanel)
						? ""
						: m.expanded,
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
	const detail = m.route.page === "person"
	const tag = m.tag.toLowerCase()
	const people = new Map<string, Entry>()
	if (kind !== "person") {
		for (const e of entries) {
			if (
				e.kind === "person" &&
				!e.deleted &&
				(!tag || extractHashtags(e.content).includes(tag))
			)
				people.set(e.id, e)
		}
	}
	return entries
		.filter(e => {
			if (e.kind !== kind || (detail && m.route.id !== e.personId)) return false
			if ((e.deleted ? "deleted" : e.done ? "done" : "active") !== m.filter)
				return false
			const person = kind === "person" ? e : people.get(e.personId)
			if (!person) return false
			if (kind === "person" && tag && !extractHashtags(e.content).includes(tag))
				return false
			return (
				!q ||
				e.content.toLocaleLowerCase().includes(q) ||
				(!detail &&
					(person.name.toLocaleLowerCase().includes(q) ||
						e.name.toLocaleLowerCase().includes(q)))
			)
		})
		.sort((a, b) => {
			if (kind === "person" && m.alphabetical)
				return a.name.localeCompare(b.name)
			if (m.filter === "deleted") return (b.deletedAt ?? 0) - (a.deletedAt ?? 0)
			if (kind === "note")
				return (b.created ?? b.updated) - (a.created ?? a.updated)
			if (kind === "reminder" && m.filter === "active")
				return a.date.localeCompare(b.date)
			return b.updated - a.updated
		})
}
