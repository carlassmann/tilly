import { Schema, Stream } from "effect"
import { Subscription } from "effect/ui"
import { ListPreferences, Message, listSettings, type Model } from "./model"

const decode = Schema.decodeUnknownSync(Schema.fromJsonString(ListPreferences))

export function listPreferences(
	model: Model,
	storage: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
) {
	if (!model.data) return false
	const value = model.preferencesLoaded
		? JSON.stringify(listSettings(model))
		: null
	return Subscription.make(
		"list-preferences",
		[model.data.account, value],
		([account, encoded]) => {
			const key = `tilly:lists:${account}`
			if (encoded === null) {
				let preferences = null
				try {
					const stored = storage().getItem(key)
					if (stored) preferences = decode(stored)
				} catch {
					// Invalid or unavailable storage leaves the toolbar at its defaults.
				}
				return Stream.succeed(
					Message.PreferencesLoaded({ account, preferences }),
				)
			}
			try {
				storage().setItem(key, encoded)
			} catch {
				// Private browsing can restrict storage. State still lasts this session.
			}
			return Stream.empty
		},
	)
}
