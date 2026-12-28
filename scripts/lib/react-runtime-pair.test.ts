import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const manifests = [
  new URL("../../package.json", import.meta.url),
  new URL("../../apps/playground/package.json", import.meta.url),
  new URL("../../apps/workspace-demo/package.json", import.meta.url),
];

const peerManifests = [
  new URL("../../packages/builder/package.json", import.meta.url),
  new URL("../../packages/panels/package.json", import.meta.url),
  new URL("../../packages/react/package.json", import.meta.url),
  new URL("../../packages/workspace/package.json", import.meta.url),
];

type Manifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const declarations = manifests.map((url) => {
  const manifest = JSON.parse(readFileSync(url, "utf8")) as Manifest;
  return { ...manifest.devDependencies, ...manifest.dependencies };
});

// React DOM checks for the exact React version at runtime, even though its peer
// range admits other patch releases. Keep the private test/apps in lockstep;
// this does not narrow the peer ranges of the published library packages.
describe("React runtime pair", () => {
  it("pins React and React DOM to one exact version throughout the private consumers", () => {
    const version = declarations[0]?.react;
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    for (const deps of declarations) {
      expect(deps.react).toBe(version);
      expect(deps["react-dom"]).toBe(version);
    }
  });

  it("resolves the same declared React and React DOM version in each consumer", () => {
    for (const [index, url] of manifests.entries()) {
      const require = createRequire(url);
      const reactVersion = require("react/package.json").version;
      const domVersion = require("react-dom/package.json").version;
      expect(reactVersion).toBe(domVersion);
      expect(reactVersion).toBe(declarations[index]?.react.replace(/^\^/, ""));
    }
  });

  it("resolves that same React instance from each library with a React peer", () => {
    const rootRequire = createRequire(manifests[0]!);
    for (const url of peerManifests) {
      const manifest = JSON.parse(readFileSync(url, "utf8")) as Manifest;
      const require = createRequire(url);
      for (const name of ["react", "react-dom"]) {
        if (!manifest.peerDependencies?.[name]) continue;
        expect(manifest.devDependencies?.[name]).toBe(declarations[0]?.react);
        expect(realpathSync(require.resolve(name))).toBe(realpathSync(rootRequire.resolve(name)));
      }
    }
  });
});
