import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: ["node_modules", "dist"],

    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    },

    fileParallelism: false,

    env: {
      DATABASE_URL: "postgresql://relay:relay@localhost:5432/relay_test",
      CLERK_SECRET_KEY: "sk_test_dummy",
      FRONTEND_URL: "http://localhost:3000",
    },
  },
});