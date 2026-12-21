import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

async function miseNodeVersion(): Promise<string> {
  const config = await readFile(".mise.toml", "utf8");
  const match = config.match(/^node = "(26\.\d+\.\d+)"$/m);
  if (!match) throw new Error("Expected an exact Node 26 version in mise");
  return match[1];
}

async function packagePnpmVersion(): Promise<string> {
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  expect(manifest.packageManager).toMatch(/^pnpm@12\.\d+\.\d+$/);
  return manifest.packageManager.slice("pnpm@".length);
}

describe("mise toolchain activation", () => {
  it("pins Node 26 and the package-declared pnpm version in mise", async () => {
    const config = await readFile(".mise.toml", "utf8");

    await miseNodeVersion();
    expect(config).toContain(`pnpm = "${await packagePnpmVersion()}"`);
  });

  it("places the pinned toolchain first for ordinary mise exec", async () => {
    const { stdout: misePath } = await execFileAsync("sh", [
      "-c",
      "command -v mise || true",
    ]);
    const mise = misePath.trim();
    if (!mise) {
      return;
    }

    const { stdout } = await execFileAsync(
      mise,
      [
        "exec",
        "--",
        "sh",
        "-c",
        "command -v node; node --version; command -v pnpm; pnpm --version",
      ],
      { env: { ...process.env, CI: "true" } },
    );
    const [nodePath, nodeVersion, pnpmPath, pnpmVersion] = stdout
      .trim()
      .split("\n");

    const pinnedNodeVersion = await miseNodeVersion();
    expect(nodePath).toContain(
      `/.local/share/mise/installs/node/${pinnedNodeVersion}/bin/node`,
    );
    expect(nodeVersion).toBe(`v${pinnedNodeVersion}`);
    const pinnedPnpmVersion = await packagePnpmVersion();
    expect(pnpmPath).toContain(
      `/.local/share/mise/installs/pnpm/${pinnedPnpmVersion}/pnpm`,
    );
    expect(pnpmVersion).toBe(pinnedPnpmVersion);
  });
});
