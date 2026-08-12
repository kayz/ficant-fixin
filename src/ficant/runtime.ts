export const LAUNCH_MESSAGE_TYPE = "ficant.app.launch.v1";

export interface FicantRuntimeConfig {
  apiBase: string;
  shellOrigin: string;
}

export interface FicantLaunchGrant {
  credential: Uint8Array;
  scopes: readonly string[];
  expiresAt: number;
}

function exactOrigin(value: string, name: string): string {
  const url = new URL(value);
  if (
    url.origin !== value ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error(`${name} 必须是精确 origin`);
  }
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    )
  ) {
    throw new Error(`${name} 必须使用 HTTPS；本机回环地址除外`);
  }
  return url.origin;
}

export function readRuntimeConfig(
  env: Record<string, string | boolean | undefined> = import.meta.env,
): FicantRuntimeConfig {
  const apiBase = String(env.VITE_FICANT_API_BASE ?? "http://127.0.0.1:8080");
  const shellOrigin = String(
    env.VITE_FICANT_SHELL_ORIGIN ?? "http://127.0.0.1:4173",
  );
  return {
    apiBase: exactOrigin(apiBase, "VITE_FICANT_API_BASE"),
    shellOrigin: exactOrigin(shellOrigin, "VITE_FICANT_SHELL_ORIGIN"),
  };
}

export function parseLaunchMessage(
  event: MessageEvent,
  config: FicantRuntimeConfig,
  parentWindow: Window,
  now = Date.now(),
): FicantLaunchGrant | null {
  if (event.origin !== config.shellOrigin || event.source !== parentWindow) {
    return null;
  }
  if (!event.data || typeof event.data !== "object") return null;

  const value = event.data as Record<string, unknown>;
  if (value.type !== LAUNCH_MESSAGE_TYPE) return null;
  const credential = byteView(value.credential);
  if (!credential || credential.byteLength === 0) {
    return null;
  }
  if (
    !Array.isArray(value.scopes) ||
    value.scopes.some((scope) => typeof scope !== "string" || scope.length === 0)
  ) {
    return null;
  }
  if (typeof value.expiresAt !== "number" || value.expiresAt <= now) return null;

  return {
    credential,
    scopes: Object.freeze([...new Set(value.scopes as string[])]),
    expiresAt: value.expiresAt,
  };
}

function byteView(value: unknown): Uint8Array | null {
  if (
    !ArrayBuffer.isView(value) ||
    Object.prototype.toString.call(value) !== "[object Uint8Array]"
  ) {
    return null;
  }
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice();
}
