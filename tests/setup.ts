import "@testing-library/jest-dom/vitest";

// jsdom does no layout, so it has no ResizeObserver. Nothing resizes in unit tests.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
