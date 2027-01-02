export function extractHashtags(summary?: string): string[] {
	if (!summary) return []
	let matches = summary.match(/(?:^|\s)(#[a-zA-Z0-9_]+)/g)
	return (matches || []).map(tag => tag.trim().toLowerCase())
}
