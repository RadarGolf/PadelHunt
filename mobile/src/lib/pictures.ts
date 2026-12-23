/** The names of the pictures friends see. */

/** Each saved face has a small copy beside it for lists: head-123.webp and head-123-icon.webp. */
export const iconPath = (face: string) => face.replace(/\.webp$/, "-icon.webp");

/** The face to load for a circle this many screen pixels wide. The icon is 160 across. */
export const faceFor = (uri: string, screenPixels: number) => (screenPixels <= 200 ? iconPath(uri) : uri);
