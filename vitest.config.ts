import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		setupFiles: ["tests/setup.ts"],
		passWithNoTests: true,
		// Tests share one database, so files must not run concurrently.
		fileParallelism: false,
	},
});
