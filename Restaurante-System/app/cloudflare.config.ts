import { bindings, defineConfig } from "cf/config";

// What each secret is, and the values for local use: .dev.vars.example

export default defineConfig({
	worker: {
		name: "restaurante",
		compatibilityDate: "2026-12-17",
		entrypoint: "./worker/index.ts",
		observability: {
			enabled: true,
			headSamplingRate: 1,
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"],
		},
		env: {
			SUPABASE_URL: bindings.secret(),
			SUPABASE_SECRET_KEY: bindings.secret(),
			RESTAURANTE_EMAIL: bindings.secret(),
			IMPRESSORA_TOKEN: bindings.secret(),
		},
	},
});
