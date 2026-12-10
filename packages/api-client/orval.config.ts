import { defineConfig } from "orval";

// Source of truth: the FastAPI OpenAPI schema exported to apps/api/openapi.json
// (`npm run openapi --workspace=api`, or automatically while the API dev server runs).
export default defineConfig({
  api: {
    input: { target: "../../apps/api/openapi.json" },
    output: {
      mode: "tags-split", // one file per API tag: auth/, admin/, products/, ...
      target: "src/generated",
      schemas: "src/generated/model",
      client: "react-query",
      httpClient: "axios", // call style `(config, options)` returning the body directly; our mutator uses fetch
      clean: true,
      override: {
        mutator: { path: "src/mutator.ts", name: "apiRequest" },
      },
    },
    hooks: { afterAllFilesWrite: "node scripts/barrel.mjs" },
  },
});
