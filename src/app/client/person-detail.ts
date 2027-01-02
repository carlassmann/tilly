import { extractHashtags } from "../features/people/lib/list-utilities"
import { testIds } from "#shared/lib/test-ids"
import { Action, Message, type Entry } from "./model"
import { Sheet } from "./motion"
import { icon, photo, relativeTime, restore, type UI } from "./view"
import { inviteLink } from "./sharing"
function togglePersonTag(content: string, tag: string) {
	if (!extractHashtags(content).includes(tag))
		return `${content.trimEnd()} ${tag}`.trimStart()
	return content
		.replace(/(^|\s)(#[a-zA-Z0-9_]+)/g, (match, space, current) =>
			current.toLowerCase() === tag ? (space === " " ? "" : space) : match,
		)
		.trim()
}

export function personOptions(ui: UI, p: Entry) {
	const { m, h, t, button, edit, run, data } = ui
	const { id } = p
	const close = Message.Expand({ id })
	const panel = m.personPanel ?? "actions"
	const title =
		panel === "sharing"
			? t(`Share ${p.name}`, `${p.name} teilen`)
			: panel === "lists"
				? t("Manage Lists", "Listen verwalten")
				: t("Actions", "Aktionen")
	const tags = extractHashtags(p.content)
	const option = (
		label: string,
		message: Message,
		glyph: Parameters<typeof icon>[1],
		testId?: string,
		danger = false,
	) =>
		h.button
			.class(danger ? "danger" : "")
			.attr("data-testid", testId)
			.prop("disabled", m.busy)
			.on("click", message)
			.children(label, icon(h, glyph))
	return h.dialog
		.key(panel)
		.class("sheet person-actions")
		.attr("aria-labelledby", "person-actions-title")
		.onMount(Sheet({}))
		.children(
			h.div.class("handle"),
			h.button
				.class("close")
				.attr("aria-label", t("Close", "Schließen"))
				.prop("disabled", m.busy)
				.on("click", close)
				.children(icon(h, "x-lg")),
			h.h2.attr("id", "person-actions-title").children(title),
			m.error
				? h.p.class("error").attr("role", "alert").children(m.error)
				: null,
			panel === "actions"
				? h.div.class("person-options").children(
						p.shared
							? null
							: option(
									t("Share", "Teilen"),
									run(Action.Access({ id })),
									"share",
								),
						option(
							t("Manage Lists", "Listen verwalten"),
							Message.PersonPanel({ panel: "lists" }),
							"collection",
						),
						option(
							t("Edit Person", "Person bearbeiten"),
							edit(p),
							"pencil-square",
							testIds.person.editButton,
						),
						p.shared
							? option(
									t("Stop sharing", "Freigabe verlassen"),
									Message.Confirm({ action: Action.Leave({ id }) }),
									"box-arrow-right",
									undefined,
									true,
								)
							: option(
									t("Delete Person", "Person löschen"),
									Message.Confirm({
										action: Action.Delete({
											id,
											personId: id,
											kind: "person",
											deleted: true,
										}),
									}),
									"trash",
									testIds.person.deleteButton,
									true,
								),
						button(t("Cancel", "Abbrechen"), close),
					)
				: panel === "lists"
					? h.div.class("memberships").children(
							h.small.children(
								t(
									`Add ${p.name} to lists or remove them from existing lists`,
									`Füge ${p.name} zu Listen hinzu oder entferne die Person aus vorhandenen Listen.`,
								),
							),
							[...new Set(ui.people.flatMap(e => extractHashtags(e.content)))]
								.sort()
								.map(tag => {
									const member = tags.includes(tag)
									return h.div
										.key(tag)
										.class("row")
										.children(
											tag,
											option(
												member
													? t("Remove", "Entfernen")
													: t("Add", "Hinzufügen"),
												run(
													Action.Save({
														draft: {
															...p,
															content: togglePersonTag(p.content, tag),
														},
													}),
												),
												member ? "x-lg" : "plus-lg",
												undefined,
												member,
											),
										)
								}),
							button(
								t("Create new list", "Neue Liste erstellen"),
								Message.List({
									list: { name: "", oldTag: "", selected: [id] },
								}),
								undefined,
								"primary",
							),
						)
					: h.div
							.class("sharing")
							.attr("data-syntwin-hidden", "")
							.children(
								h.small.children(
									t(
										"Invite others to collaborate on this person's notes and reminders.",
										"Lade andere ein, an Notizen und Erinnerungen dieser Person mitzuarbeiten.",
									),
								),
								h.strong.children(t("Invite link", "Einladungslink")),
								!data.signedIn
									? button(
											t("Sign In", "Anmelden"),
											run(Action.SignIn()),
											undefined,
											"primary",
										)
									: m.notice.includes("/app/invite#/person/")
										? inviteLink(ui)
										: data.plus
											? button(
													t("Generate invite link", "Einladungslink erstellen"),
													run(Action.Invite({ id })),
													undefined,
													"primary",
												)
											: h.button
													.class("primary")
													.prop("disabled", true)
													.children(
														t("Sharing requires Plus", "Teilen erfordert Plus"),
													),
								m.error
									? button(
											t("Retry", "Erneut versuchen"),
											run(Action.Access({ id })),
										)
									: null,
								[true, false].map(pending => {
									const records = m.access.filter(a => !!a.pending === pending)
									return h.section.children(
										h.strong.children(
											pending
												? t("Pending invites", "Offene Einladungen")
												: t("Collaborators", "Mitwirkende"),
										),
										!m.accessLoaded
											? h.small.children(t("Loading…", "Wird geladen…"))
											: !records.length
												? h.small.children(
														pending
															? t(
																	"No pending invites",
																	"Keine offenen Einladungen",
																)
															: t(
																	"No collaborators yet",
																	"Noch keine Mitwirkenden",
																),
													)
												: null,
										records.map(a =>
											h.div.key(a.group).children(
												h.small.children(
													a.pending
														? t(
																`Pending invite · Created ${a.members}`,
																`Offene Einladung · Erstellt am ${a.members}`,
															)
														: t(
																`Active access · ${a.members}`,
																`Aktiver Zugriff · ${a.members}`,
															),
												),
												button(
													a.pending
														? t("Cancel invite", "Einladung zurückziehen")
														: t("Remove access", "Zugriff entziehen"),
													Message.Confirm({
														action: Action.Revoke({ id, group: a.group }),
													}),
													undefined,
													"danger",
												),
											),
										),
									)
								}),
							),
		)
}

export function deletedPerson(ui: UI, e: Entry) {
	const { h, t } = ui
	const age = relativeTime(ui, e.deletedAt ?? e.updated)
	const days = Math.max(
		0,
		30 - Math.floor((Date.now() - (e.deletedAt ?? e.updated)) / 86400000),
	)
	const toggle = Message.Expand({ id: e.id })
	return h.button
		.class("entry deleted-person")
		.attr("aria-haspopup", "dialog")
		.on("click", toggle)
		.children(
			e.images[0]
				? photo(h, e.images[0], 96)
				: h.span.class("initial").children(e.name.slice(0, 1)),
			h.span
				.class("identity")
				.children(
					h.strong.children(highlight(ui, e.name)),
					h.small.children(icon(h, "trash"), age),
					h.span
						.class("countdown")
						.children(
							t(
								`Permanently deleted in ${days} days.`,
								`Endgültige Löschung in ${days} Tagen.`,
							),
						),
					h.span.class("preview").children(summary(ui, e.content)),
				),
		)
}

export function restorePerson(ui: UI, e: Entry) {
	const { h, m, t } = ui
	const age = relativeTime(ui, e.deletedAt ?? e.updated)
	return h.dialog
		.key("restore-person")
		.class("sheet restore-person")
		.attr("aria-labelledby", "editor-title")
		.onMount(Sheet({}))
		.children(
			h.div.class("handle"),
			h.button
				.class("close")
				.attr("aria-label", t("Close", "Schließen"))
				.prop("disabled", m.busy)
				.on("click", Message.Expand({ id: e.id }))
				.children(icon(h, "x-lg")),
			h.h1
				.attr("id", "editor-title")
				.children(t(`Restore ${e.name}`, `${e.name} wiederherstellen`)),
			h.small.children(
				t(
					`This person was deleted ${age}. Would you like to restore them?`,
					`Diese Person wurde ${age} gelöscht. Möchtest du sie wiederherstellen?`,
				),
			),
			restore(ui, e),
		)
}

export function highlight({ h, m }: UI, text: string) {
	const q = m.query.trim()
	if (!q) return text
	const pattern = new RegExp(
		`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
		"gi",
	)
	return text
		.split(pattern)
		.map((part, i) => (i % 2 ? h.mark.children(part) : part))
}
export function summary(ui: UI, text: string) {
	return text
		.split(/(#[a-zA-Z0-9_]+)/)
		.map((part, i) =>
			(i % 2 ? ui.h.strong : ui.h.span).children(highlight(ui, part)),
		)
}
