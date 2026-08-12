import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  parseLaunchMessage,
  readRuntimeConfig,
  type FicantLaunchGrant,
  type FicantRuntimeConfig,
} from "./runtime";
import styles from "./LaunchGate.module.css";

interface FicantLaunchState {
  config: FicantRuntimeConfig;
  grant: FicantLaunchGrant | null;
  isAuthorized: boolean;
  hasScope: (scope: string) => boolean;
}

const LaunchContext = createContext<FicantLaunchState | null>(null);

export function FicantLaunchProvider({ children }: { children: ReactNode }) {
  const config = useMemo(() => readRuntimeConfig(), []);
  const [grant, setGrant] = useState<FicantLaunchGrant | null>(null);

  useEffect(() => {
    const receiveLaunch = (event: MessageEvent) => {
      const next = parseLaunchMessage(event, config, window.parent);
      if (next) setGrant(next);
    };
    window.addEventListener("message", receiveLaunch);
    return () => window.removeEventListener("message", receiveLaunch);
  }, [config]);

  useEffect(() => {
    if (!grant) return;
    const remaining = grant.expiresAt - Date.now();
    if (remaining <= 0) {
      setGrant(null);
      return;
    }
    const timer = window.setTimeout(() => setGrant(null), remaining);
    return () => window.clearTimeout(timer);
  }, [grant]);

  const value = useMemo<FicantLaunchState>(
    () => ({
      config,
      grant,
      isAuthorized: grant !== null,
      hasScope: (scope) => grant?.scopes.includes(scope) ?? false,
    }),
    [config, grant],
  );

  return <LaunchContext.Provider value={value}>{children}</LaunchContext.Provider>;
}

export function useFicantLaunch(): FicantLaunchState {
  const value = useContext(LaunchContext);
  if (!value) throw new Error("useFicantLaunch 必须在 FicantLaunchProvider 内使用");
  return value;
}

export function LaunchGate({ children }: { children: ReactNode }) {
  const { isAuthorized } = useFicantLaunch();
  if (isAuthorized) return children;

  return (
    <main className={styles.page} data-testid="launch-gate">
      <section className={styles.panel} aria-live="polite">
        <div className={styles.brand}>FIXIN</div>
        <h1>Fixin Classic</h1>
        <p>正在等待 Ficant 平台授权</p>
        <span className={styles.status}>连接中</span>
      </section>
    </main>
  );
}
