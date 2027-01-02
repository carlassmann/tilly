import { extractHashtags } from "../features/people/lib/list-utilities"
export function togglePersonTag(content: string, tag: string) {
	if (!extractHashtags(content).includes(tag))
		return `${content.trimEnd()} ${tag}`.trimStart()
	return content
		.replace(/(^|\s)(#[a-zA-Z0-9_]+)/g, (match, space, current) =>
			current.toLowerCase() === tag ? (space === " " ? "" : space) : match,
		)
		.trim()
}
