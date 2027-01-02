export async function dataURLToFile(
	dataURL: string,
	filename = "avatar.jpg",
): Promise<File> {
	let response = await fetch(dataURL)
	let blob = await response.blob()
	return new File([blob], filename, { type: blob.type })
}
