import { defineConfig } from "vitest/config";

// NFR-11: automated tests for BR-02–BR-05 (src/lib/business-rules.test.js).
// These are pure-function tests with no DOM involved, so plain "node" is
// enough — no jsdom dependency needed.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.{js,jsx,ts,tsx}"],
  },
});
