import { Effect } from "effect"
import { Mount } from "effect/ui"
import { Action } from "./model"
import { authButtons, type UI } from "./view"

const InviteLink = Mount.make("Share invitation", {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const field = node.querySelector("input")!
		const copy = node.querySelector("button")!
		const share = node.querySelector<HTMLButtonElement>(".share")!
		const result = node.querySelector("output")!
		const controller = new AbortController()
		const { signal } = controller
		const de = node.lang === "de"
		share.hidden = !navigator.share
		copy.addEventListener(
			"click",
			async () => {
				try {
					await navigator.clipboard.writeText(field.value)
					result.textContent = de ? "Kopiert!" : "Copied!"
				} catch {
					field.select()
					result.textContent = de
						? "Kopiere den ausgewählten Link."
						: "Copy the selected link."
				}
			},
			{ signal },
		)
		share.addEventListener(
			"click",
			async () => {
				try {
					await navigator.share({ url: field.value })
				} catch (error) {
					if (!(error instanceof DOMException && error.name === "AbortError"))
						field.select()
				}
			},
			{ signal },
		)
		return Effect.sync(() => controller.abort())
	}),
)

export function inviteLink({ h, t, m, data }: UI) {
	const label = t("Invite link", "Einladungslink")
	return h.section
		.class("notice")
		.attr("data-syntwin-hidden", "")
		.attr("lang", data.locale)
		.onMount(InviteLink({}))
		.children(
			h.h2.children(label),
			h.p.children(
				t(
					"Anyone with this link can read and edit this person’s notes and reminders.",
					"Alle mit diesem Link können die Notizen und Erinnerungen dieser Person lesen und bearbeiten.",
				),
			),
			h.input
				.attr("aria-label", label)
				.attr("readonly", "")
				.prop("value", m.notice),
			h.button.children(t("Copy link", "Link kopieren")),
			h.button.class("share").children(t("Share link", "Link teilen")),
			h.output.attr("role", "status"),
		)
}

export function invitation(ui: UI) {
	const { h, m, t, data, button, go, run } = ui
	return h.section
		.class("welcome")
		.children(
			h.h1.children(t("Invitation", "Einladung")),
			!m.route.validInvite
				? [
						h.p.children(
							t(
								"This invitation is invalid. Ask for a new link.",
								"Diese Einladung ist ungültig. Bitte um einen neuen Link.",
							),
						),
						button(t("People", "Personen"), go("people")),
					]
				: m.busy
					? h.p
							.attr("role", "status")
							.children(t("Opening invitation…", "Einladung wird geöffnet…"))
					: !m.online
						? h.p.children(
								t(
									"Connect to the internet to open this invitation.",
									"Verbinde dich mit dem Internet, um diese Einladung zu öffnen.",
								),
							)
						: data.signedIn
							? button(
									t("Accept invitation", "Einladung annehmen"),
									run(Action.Accept()),
									undefined,
									"primary",
								)
							: [
									h.p.children(
										t(
											"Sign in to add the shared person to your account.",
											"Melde dich an, um die geteilte Person zu deinem Konto hinzuzufügen.",
										),
									),
									authButtons(ui),
								],
		)
}
