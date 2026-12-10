const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a well-formed UUID; used to turn a malformed id in a URL into a 404 before any request is made. */
export const isUuid = (v: string) => UUID.test(v);

/** The short reference shown to people (order numbers, support): the first 8 characters, e.g. "A1B2C3D4". Search accepts it. */
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();
