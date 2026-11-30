import { afterEach } from "vitest";

// Only wire up jest-dom / RTL cleanup when a DOM is present (component tests).
if (typeof document !== "undefined") {
    const { cleanup } = await import("@testing-library/react");
    await import("@testing-library/jest-dom/vitest");
    afterEach(() => cleanup());
}
