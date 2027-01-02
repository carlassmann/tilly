import "./app/index.css"
import "./www/site.css"
import {
	PUBLIC_SYNTWIN_ENABLED,
	PUBLIC_SYNTWIN_ROOM_ID,
} from "./shared/public-env"

const root = document.getElementById("root")
const demo = document.getElementById("demo")
if (root) {
	const { mount } = await import("./app/client/main")
	mount(root)
} else if (demo) {
	const { mountDemo } = await import("./www/demo/demo-phone-app")
	mountDemo(demo)
} else {
	if (PUBLIC_SYNTWIN_ENABLED && PUBLIC_SYNTWIN_ROOM_ID) {
		const script = document.createElement("script")
		script.src = "https://my.syntwin.ai/omny.js"
		script.async = true
		script.dataset.room = PUBLIC_SYNTWIN_ROOM_ID
		script.dataset.context =
			"The visitor is on Tilly's public website, exploring whether Tilly is useful to them."
		document.body.append(script)
	}
	const phone = document.querySelector("iframe")
	if (phone) {
		const { play } = await import("./www/demo/stage")
		play(phone)
	}
}
