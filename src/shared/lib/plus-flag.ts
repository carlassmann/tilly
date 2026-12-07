export { hasPlusFlag }

// Grants Plus without a subscription. Set `{ "plus": true }` in the user's
// public metadata in the Clerk dashboard; users can't edit public metadata.
function hasPlusFlag(publicMetadata: unknown): boolean {
	if (typeof publicMetadata !== "object" || publicMetadata === null) {
		return false
	}
	return (publicMetadata as { plus?: unknown }).plus === true
}
