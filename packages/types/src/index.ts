/**
 * Hand-written shared types. API request/response types are NOT defined here:
 * they are generated from the FastAPI OpenAPI schema into @repo/api-client.
 */

/** Mirrors the `Literal["admin", "user"]` role names in the API. */
export type RoleName = "admin" | "user";
