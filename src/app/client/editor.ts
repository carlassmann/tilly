import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { testIds } from "#shared/lib/test-ids"
import { Action, type Draft } from "./model"
import { icon, markdown, photo, type UI } from "./view"
import "./editor.css"
import { avatarCrop } from "./avatar-crop"

const Preview = Mount.make(
	"Local image preview",
	{ args: { file: Schema.File } },
	(node: HTMLImageElement, { file }) =>
		Effect.callback<never>(() => {
			const url = URL.createObjectURL(file)
			node.src = url
			return Effect.sync(() => URL.revokeObjectURL(url))
		}),
)

const formats = [
	["b", "type-bold", "Bold", "Fett"],
	["i", "type-italic", "Italic", "Kursiv"],
	["k", "link-45deg", "Link", "Link"],
	["l", "list-ul", "List", "Liste"],
	["h", "type-h3", "Heading", "Überschrift"],
] as const

// Keep selection and focus in the browser. The ordinary input handler updates Draft.
function format(field: HTMLTextAreaElement, key: string) {
	if (field.readOnly) return
	let { selectionStart: start, selectionEnd: end } = field
	const { value } = field
	field.focus()
	if (key === "l" || key === "h") {
		const from = value.slice(0, start).lastIndexOf("\n") + 1
		const prefix = key === "h" ? "### " : "- "
		const remove = value.startsWith(prefix, from)
		const offset = remove ? -prefix.length : prefix.length
		field.setRangeText(
			remove ? "" : prefix,
			from,
			remove ? from + prefix.length : from,
		)
		field.setSelectionRange(
			Math.max(from, start + offset),
			Math.max(from, end + offset),
		)
	} else {
		if (start === end) {
			while (start && /\S/.test(value[start - 1])) start--
			while (end < value.length && /\S/.test(value[end])) end++
		}
		const left = key === "k" ? "[" : key === "b" ? "**" : "*"
		const right =
			key === "k"
				? (value.slice(end).match(/^\]\([^)]*\)/)?.[0] ?? "](url)")
				: left
		const selected = value.slice(start, end)
		const wrapped =
			key === "k"
				? /^\[(.+)\]\(.+\)$/
				: key === "b"
					? /^\*\*(.+)\*\*$/s
					: /^\*(?!\*)(.+)\*$/s
		const inner = selected.match(wrapped)?.[1]
		const remove =
			value.slice(0, start).endsWith(left) && value.startsWith(right, end)
		if (remove) {
			field.setRangeText(
				selected,
				start - left.length,
				end + right.length,
				"select",
			)
		} else if (inner) {
			field.setRangeText(inner, start, end, "select")
		} else {
			field.setRangeText(
				left + selected + (key === "k" ? "](url)" : right),
				start,
				end,
			)
			field.setSelectionRange(start + left.length, end + left.length)
		}
	}
	field.dispatchEvent(new Event("input", { bubbles: true }))
}

const EditorKeys = Mount.make("Editor shortcuts", {}, (form: HTMLFormElement) =>
	Effect.callback<never>(() => {
		const controller = new AbortController()
		const { signal } = controller
		form.addEventListener(
			"invalid",
			event => {
				const field = event.target
				if (
					!(
						field instanceof HTMLInputElement ||
						field instanceof HTMLTextAreaElement
					) ||
					!field.hasAttribute("aria-describedby")
				)
					return
				event.preventDefault()
				field.setAttribute("aria-invalid", "true")
				if (field === form.querySelector(":invalid")) field.focus()
			},
			{ signal, capture: true },
		)
		form.addEventListener(
			"input",
			event => {
				const field = event.target
				if (field instanceof HTMLElement && field.matches(":valid"))
					field.removeAttribute("aria-invalid")
			},
			{ signal },
		)
		const note = form.querySelector<HTMLTextAreaElement>(
			"textarea[data-markdown]",
		)
		if (matchMedia("(pointer: fine)").matches) {
			requestAnimationFrame(() => {
				if (
					signal.aborted ||
					(form.matches(":focus-within") &&
						!form.querySelector("[data-testid=person-form-name-input]:focus"))
				)
					return
				form
					.querySelector<HTMLElement>(
						".editor-avatar input[type=file], .editor-picker button",
					)
					?.focus()
			})
		}
		form.addEventListener(
			"keydown",
			event => {
				if (
					event.isComposing ||
					event.repeat ||
					event.shiftKey ||
					event.altKey ||
					!(event.metaKey || event.ctrlKey)
				)
					return
				if (
					note &&
					event.target === note &&
					formats.some(([key]) => key === event.key)
				) {
					event.preventDefault()
					format(note, event.key)
				}
			},
			{ signal },
		)
		form.addEventListener(
			"click",
			event => {
				const target = event.target
				if (target instanceof HTMLInputElement && target.type === "file")
					target.value = ""
				if (
					note &&
					target instanceof HTMLButtonElement &&
					target.dataset.format
				)
					format(note, target.dataset.format)
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

function toolbar({ h, t, m }: UI, text: string) {
	const tools = h.div
		.class("editor-tools")
		.attr("inert", m.busy ? "" : undefined)
	return tools.children(
		formats.map(([key, symbol, en, de]) =>
			h.button
				.key(key)
				.attr("type", "button")
				.attr("data-format", key)
				.attr("aria-label", t(en, de))
				.attr("title", `${t(en, de)} (Ctrl/⌘ + ${key.toUpperCase()})`)
				.children(icon(h, symbol)),
		),
		text.trim()
			? h.details.children(
					h.summary.children(
						h.span.children(icon(h, "eye"), t("Preview", "Vorschau")),
						h.span.children(icon(h, "pencil-square"), t("Edit", "Bearbeiten")),
					),
					markdown(h, text, true),
				)
			: h.span
					.class("empty-preview")
					.children(icon(h, "eye"), t("Preview", "Vorschau")),
	)
}

function images({ h, t, edit, button, data, m }: UI, d: Draft) {
	const change = (patch: Partial<Draft>) => edit({ ...d, ...patch })
	const remove = t("Remove", "Entfernen")
	const count = d.images.length + d.attachments.length
	const local = (file: File) =>
		h.img.class("initial").attr("alt", file.name).onMount(Preview({ file }))
	const input = h.input
		.attr("type", "file")
		.attr("accept", "image/*")
		.prop("disabled", m.busy || (d.kind === "note" && !data.plus))
	if (d.kind === "person") {
		return h.div.class("editor-avatar").children(
			h.label.children(
				"Avatar",
				h.span.class("upload").children(
					d.attachments[0]
						? local(d.attachments[0])
						: d.images[0]
							? photo(h, d.images[0], 96)
							: h.span.class("initial").children("?"),
					h.span.children(
						count
							? t("Change Image", "Bild ändern")
							: t("Upload Image", "Bild hochladen"),
					),
					input
						.key(d.crop ? "cropping" : "choose")
						.on("change", ({ files }) => change({ crop: files[0] })),
				),
			),
			d.crop ? avatarCrop(h, t, d, d.crop) : null,
			count
				? button(
						t("Remove Avatar", "Avatar entfernen"),
						change(
							d.attachments.length
								? { attachments: [] }
								: { images: [], removed: d.images },
						),
						undefined,
						"danger",
					)
				: null,
		)
	}
	const removeButton = (patch: Partial<Draft>, name: string) =>
		h.button
			.attr("type", "button")
			.attr("aria-label", `${remove}: ${name}`)
			.prop("disabled", m.busy)
			.on("click", change(patch))
			.children(icon(h, "x-lg"))
	return h.div.class("editor-images").children(
		data.plus
			? t("Images", "Bilder")
			: t("Images (requires Plus)", "Bilder (erfordert Plus)"),
		count
			? h.div.class("editor-thumbnails").children(
					d.images.map((id, index) =>
						h.div.key(id).children(
							photo(h, id, 96),
							removeButton(
								{
									images: d.images.filter(i => i !== id),
									removed: [...d.removed, id],
								},
								String(index + 1),
							),
						),
					),
					d.attachments.map((file, index) =>
						h.div
							.key(`new-${index}`)
							.children(
								local(file),
								removeButton(
									{ attachments: d.attachments.filter((_, i) => i !== index) },
									file.name,
								),
							),
					),
				)
			: null,
		count < 10
			? h.label.class("upload").children(
					icon(h, "plus-lg"),
					`${t("Add images", "Bilder hinzufügen")} (${count}/10)`,
					input.prop("multiple", true).on("change", ({ files }) =>
						change({
							attachments: [...d.attachments, ...files.slice(0, 10 - count)],
						}),
					),
				)
			: null,
	)
}

const Picker = Mount.make("Choose a person", {}, (node: HTMLDivElement) =>
	Effect.callback<never>(() => {
		const search = node.querySelector("input")!
		const controller = new AbortController()
		const { signal } = controller
		const open = () => search.setAttribute("aria-expanded", "true")
		search.addEventListener("click", open, { signal })
		search.addEventListener("input", open, { signal })
		node.addEventListener(
			"keydown",
			event => {
				if (
					event.key === "Escape" &&
					search.getAttribute("aria-expanded") === "true"
				) {
					event.preventDefault()
					search.setAttribute("aria-expanded", "false")
					search.focus()
				}
				if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
				event.preventDefault()
				open()
				const buttons = Array.from(node.querySelectorAll("button"))
				const index = buttons.findIndex(button => button === event.target)
				const next = index + (event.key === "ArrowDown" ? 1 : -1)
				if (next < 0 || next >= buttons.length) search.focus()
				else buttons[next].focus()
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

function personPicker({ h, t, people, edit, m }: UI, d: Draft) {
	const selected = people.find(p => p.id === d.personId)
	// New notes and reminders have an empty name; clear the search on selection.
	const query = d.name.toLocaleLowerCase()
	const matches = selected
		? [selected]
		: people.filter(p => p.name.toLocaleLowerCase().includes(query))
	const container = h.div.class("editor-picker")
	const picker = (
		selected ? container : container.onMount(Picker({}))
	).children(
		selected
			? null
			: h.label.children(
					h.input
						.attr("type", "search")
						.attr("role", "combobox")
						.attr("aria-controls", "editor-people")
						.attr("aria-expanded", "false")
						.attr("aria-label", "Person")
						.attr("readonly", m.busy ? "" : undefined)
						.attr("placeholder", t("Search people...", "Personen suchen..."))
						.prop("value", d.name)
						.on("input", ({ value }) => edit({ ...d, name: value })),
					icon(h, "chevron-down"),
				),
		h.div
			.attr("id", "editor-people")
			.attr("role", selected ? undefined : "listbox")
			.children(
				matches.length
					? matches.map(p =>
							h.button
								.key(p.id)
								.attr("type", "button")
								.attr("role", selected ? undefined : "option")
								.prop("disabled", m.busy)
								.attr(
									"aria-label",
									selected
										? t(`Change person: ${p.name}`, `Person ändern: ${p.name}`)
										: p.name,
								)
								.on(
									"click",
									edit({ ...d, name: "", personId: selected ? "" : p.id }),
								)
								.children(
									selected
										? null
										: p.images[0]
											? photo(h, p.images[0], 96)
											: h.span.class("initial").children(p.name.slice(0, 1)),
									p.name,
									selected ? icon(h, "chevron-down") : null,
								),
						)
					: h.small.children(t("No people found", "Keine Personen gefunden")),
			),
	)
	return {
		picker,
		selected,
		match: matches.length === 1 ? matches[0] : undefined,
	}
}

function dateField({ h, t, edit, m }: UI, d: Draft) {
	const note = d.kind === "note"
	return h.label.children(
		note ? t("Date", "Datum") : t("When?", "Wann?"),
		h.input
			.prop("required", true)
			.attr("aria-describedby", "date-error")
			.attr("type", "date")
			.attr("readonly", m.busy ? "" : undefined)
			.attr("data-testid", note ? undefined : testIds.reminder.formDueInput)
			.prop("value", d.date)
			.on("input", ({ value }) => edit({ ...d, date: value })),
		h.small
			.class("editor-error")
			.attr("id", "date-error")
			.children(
				note
					? t("Date is required", "Datum ist erforderlich")
					: t("Due date is required", "Fälligkeitsdatum ist erforderlich"),
			),
	)
}

function recurrence(ui: UI, d: Draft) {
	const { h, t, edit, m } = ui
	const units = [
		["day", t("Day(s)", "Tag(e)")],
		["week", t("Week(s)", "Woche(n)")],
		["month", t("Month(s)", "Monat(e)")],
		["year", t("Year(s)", "Jahr(e)")],
	] as const
	return h.div.children(
		dateField(ui, d),
		h.label.class("editor-switch").children(
			t("Repeat reminder", "Erinnerung wiederholen"),
			h.input
				.attr("type", "checkbox")
				.attr("role", "switch")
				.prop("disabled", m.busy)
				.prop("checked", !!d.unit)
				.on("change", edit({ ...d, unit: d.unit ? "" : "day", interval: "1" })),
		),
		d.unit
			? h.div.class("editor-repeat").children(
					h.label.children(
						t("Repeat every", "Wiederholen alle"),
						h.input
							.attr("type", "number")
							.attr("readonly", m.busy ? "" : undefined)
							.attr("inputmode", "numeric")
							.attr("min", "1")
							.prop("required", true)
							.prop("value", d.interval)
							.on("input", ({ value }) => edit({ ...d, interval: value })),
					),
					h.label.children(
						t("Repeat unit", "Einheit"),
						h.select
							.prop("disabled", m.busy)
							.on("change", ({ value }) =>
								edit({ ...d, unit: value as Draft["unit"] }),
							)
							.children(
								units.map(([unit, label]) =>
									h.option
										.key(unit)
										.attr("value", unit)
										.prop("selected", unit === d.unit)
										.children(label),
								),
							),
					),
				)
			: null,
	)
}

export function editor(ui: UI, d: Draft) {
	const { h, t, m, button, run, edit, people } = ui
	const person = d.kind === "person"
	const note = d.kind === "note"
	const choose = !person && !d.id && !m.route.id
	const name = people.find(p => p.id === d.personId)?.name
	const description = person
		? d.id
			? t(
					"Update this person's details and avatar.",
					"Aktualisiere die Angaben und den Avatar dieser Person.",
				)
			: t("Add a new Person to Tilly", "Füge eine neue Person zu Tilly hinzu")
		: note
			? d.id
				? t(
						"Update the details of this note.",
						"Aktualisiere die Details dieser Notiz.",
					)
				: name
					? t(
							`Capture a moment, conversation, or experience you shared with ${name}.`,
							`Halte einen Moment, ein Gespräch oder eine gemeinsame Erfahrung mit ${name} fest.`,
						)
					: t(
							"Choose who this note is about.",
							"Wähle, über wen diese Notiz ist.",
						)
			: d.id
				? t(
						"Update the reminder details below.",
						"Aktualisiere die Details der Erinnerung.",
					)
				: name
					? t(
							`Set a reminder for ${name}.`,
							`Lege eine Erinnerung für ${name} fest.`,
						)
					: t(
							"Choose who this reminder is for.",
							"Wähle, für wen diese Erinnerung ist.",
						)
	const title = h.h1
		.attr("id", "editor-title")
		.children(
			d.id
				? person
					? t("Edit Person", "Person bearbeiten")
					: note
						? t("Edit Note", "Notiz bearbeiten")
						: t("Edit Reminder", "Erinnerung bearbeiten")
				: person
					? t("New Person", "Neue Person")
					: note
						? t("Add a Note", "Notiz hinzufügen")
						: choose
							? t("Add Reminder", "Erinnerung hinzufügen")
							: t("Reminder", "Erinnerung"),
		)
	const selection = choose ? personPicker(ui, d) : null
	if (selection && !selection.selected) {
		const { picker, match } = selection
		return h.form
			.key("choose-person")
			.class("panel editor")
			.on("submit", edit(match ? { ...d, name: "", personId: match.id } : d), {
				preventDefault: true,
			})
			.children(title, h.small.children(description), picker)
	}
	return h.form
		.key(d.kind)
		.class(`panel editor editor-${d.kind}-form`)
		.attr("aria-busy", m.busy ? "true" : "false")
		.onMount(EditorKeys({}))
		.on("submit", run(Action.Save({ draft: d })), { preventDefault: true })
		.children(
			title,
			person || choose || d.id ? h.small.children(description) : null,
			person ? images(ui, d) : (selection?.picker ?? null),
			person
				? h.label.children(
						"Name",
						h.input
							.prop("required", true)
							.attr("aria-describedby", "name-error")
							.attr("data-testid", testIds.person.formNameInput)
							.attr("readonly", m.busy ? "" : undefined)
							.attr(
								"placeholder",
								t("How do you call this person", "Wie nennst du diese Person?"),
							)
							.prop("value", d.name)
							.on("input", ({ value }) => edit({ ...d, name: value })),
						h.small
							.class("editor-error")
							.attr("id", "name-error")
							.children(t("Name is required", "Name ist erforderlich")),
					)
				: null,
			h.label
				.attr("for", "editor-content")
				.children(
					person
						? t("Summary", "Beschreibung")
						: note
							? t("Note", "Notiz")
							: t(
									"What shouldn't you forget?",
									"Was solltest du nicht vergessen?",
								),
				),
			h.div.class(note ? "editor-note" : "").children(
				note ? toolbar(ui, d.content) : null,
				h.textarea
					.attr("id", "editor-content")
					.attr("aria-describedby", person ? undefined : "content-error")
					.attr("readonly", m.busy ? "" : undefined)
					.attr("data-markdown", note ? "" : undefined)
					.attr(
						"placeholder",
						person
							? t(
									"A few key facts that help you find them",
									"Ein paar Fakten, die dir beim Finden helfen",
								)
							: note
								? t(
										"Document your conversation and what matters most",
										"Dokumentiere euer Gespräch und was am wichtigsten ist",
									)
								: t(
										"Set a reminder to follow up when it matters",
										"Erinnerung setzen, um dich zu melden, wenn es wichtig ist",
									),
					)
					.attr(
						"data-testid",
						person
							? testIds.person.formSummaryInput
							: note
								? testIds.note.formContentInput
								: testIds.reminder.formTextInput,
					)
					.prop("required", !person)
					.prop("value", d.content)
					.on("input", ({ value }) => edit({ ...d, content: value })),
			),
			person
				? null
				: h.small
						.class("editor-error")
						.attr("id", "content-error")
						.children(
							note
								? t("Content is required", "Inhalt ist erforderlich")
								: t(
										"Reminder text is required",
										"Erinnerungstext ist erforderlich",
									),
						),
			d.kind === "reminder" ? recurrence(ui, d) : null,
			note ? images(ui, d) : null,
			note ? dateField(ui, d) : null,
			note
				? h.label.class("editor-switch").children(
						h.span.children(
							t("Pin", "Anheften"),
							h.small.children(
								t(
									"Pinned notes always appear at the top of the list",
									"Angeheftete Notizen erscheinen immer oben in der Liste",
								),
							),
						),
						h.input
							.attr("type", "checkbox")
							.attr("role", "switch")
							.prop("disabled", m.busy)
							.prop("checked", d.pinned)
							.on("change", edit({ ...d, pinned: !d.pinned })),
					)
				: null,
			h.div.class("editor-actions").children(
				person ? null : button(t("Cancel", "Abbrechen"), edit(null)),
				h.button
					.class("primary")
					.attr("type", "submit")
					.attr("data-testid", testIds[d.kind].formSubmit)
					.attr("title", "Ctrl/⌘ + Enter")
					.prop("disabled", m.busy)
					.children(
						m.busy
							? t("Saving…", "Speichern…")
							: person
								? d.id
									? t("Save Changes", "Änderungen speichern")
									: t("Create Person", "Person erstellen")
								: t("Save", "Speichern"),
					),
			),
		)
}
