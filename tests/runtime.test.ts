import { describe, expect, it } from "vitest";
import {
  LAUNCH_MESSAGE_TYPE,
  parseLaunchMessage,
  readRuntimeConfig,
} from "../src/ficant/runtime";

const config = readRuntimeConfig({
  VITE_FICANT_API_BASE: "https://api.example.test",
  VITE_FICANT_SHELL_ORIGIN: "https://shell.example.test",
});

function launchEvent(
  origin: string,
  source: Window | null,
  expiresAt: number,
): MessageEvent {
  return {
    origin,
    source,
    data: {
      type: LAUNCH_MESSAGE_TYPE,
      credential: new TextEncoder().encode("short-lived"),
      scopes: ["experiment:read", "experiment:read"],
      expiresAt,
    },
  } as MessageEvent;
}

describe("Ficant runtime boundary", () => {
  it("accepts one valid short-lived launch grant", () => {
    const source = window;
    const event = launchEvent(config.shellOrigin, source, 2_000);

    const grant = parseLaunchMessage(event, config, source, 1_000);

    expect(grant?.scopes).toEqual(["experiment:read"]);
    expect(new TextDecoder().decode(grant?.credential)).toBe("short-lived");
  });

  it.each([
    ["wrong origin", "https://attacker.example", window, 2_000],
    ["wrong source", config.shellOrigin, null, 2_000],
    ["expired", config.shellOrigin, window, 999],
  ])("rejects %s", (_label, origin, source, expiresAt) => {
    const event = launchEvent(String(origin), source as Window | null, Number(expiresAt));

    expect(parseLaunchMessage(event, config, window, 1_000)).toBeNull();
  });

  it("requires exact HTTPS origins outside loopback development", () => {
    expect(() =>
      readRuntimeConfig({
        VITE_FICANT_API_BASE: "https://api.example.test/grpc",
        VITE_FICANT_SHELL_ORIGIN: "https://shell.example.test",
      }),
    ).toThrow("精确 origin");

    expect(() =>
      readRuntimeConfig({
        VITE_FICANT_API_BASE: "http://api.example.test",
        VITE_FICANT_SHELL_ORIGIN: "https://shell.example.test",
      }),
    ).toThrow("必须使用 HTTPS");
  });
});
