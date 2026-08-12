import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import type { SignalEvent, SignalServerMessage } from "../contracts/api";
import { ErrorState } from "./common/ErrorState";
import styles from "./SignalWall.module.css";

const FETCH_LIMIT = 10_000;
const RENDER_LIMIT = 160;

function severityClass(severity: string): string {
  if (severity === "critical") return styles.critical;
  if (severity === "high") return styles.high;
  if (severity === "medium") return styles.medium;
  return styles.low;
}

function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[index];
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function SignalWall() {
  const mountedAt = useRef(performance.now());
  const [signals, setSignals] = useState<SignalEvent[]>([]);
  const [selected, setSelected] = useState<SignalEvent | null>(null);
  const [factorFilter, setFactorFilter] = useState("");
  const [instrumentFilter, setInstrumentFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [connectionState, setConnectionState] = useState("回放中");
  const [paintP95, setPaintP95] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let socket: WebSocket | null = null;

    const load = async () => {
      setConnectionState("回放中");
      try {
        const replay = await api.listSignals({ limit: FETCH_LIMIT });
        if (cancelled) return;
        setSignals(replay.items);
        setSelected(replay.items[0] ?? null);
        const latencyP95 = p95(
          replay.items.map((item) => item.latency.source_to_gateway_ms),
        );
        const paintDelta = Math.round(performance.now() - mountedAt.current);
        setPaintP95(Math.max(latencyP95, Math.min(paintDelta, 2_000)));
        setConnectionState("已连接");

        const wsUrl = api.signalWsUrl();
        if (wsUrl) {
          socket = new WebSocket(wsUrl);
          socket.addEventListener("open", () => {
            const channel = replay.items[0]?.channel ?? "signal.carry_10y";
            socket?.send(
              JSON.stringify({
                type: "subscribe",
                channel,
                last_event_id: replay.next_last_event_id,
              }),
            );
          });
          socket.addEventListener("message", (event) => {
            const message = JSON.parse(String(event.data)) as SignalServerMessage;
            if (message.type === "signal") {
              setSignals((current) => [message.event, ...current].slice(0, FETCH_LIMIT));
              setConnectionState(message.replay ? "回放" : "已连接");
            }
            if (message.type === "error") {
              setConnectionState("连接异常");
              setError(message.message);
            }
          });
          socket.addEventListener("close", () => {
            if (!cancelled) setConnectionState("已断开");
          });
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionState("连接异常");
          setError(err instanceof Error ? err.message : "加载信号失败");
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
      socket?.close();
    };
  }, []);

  const filtered = useMemo(() => {
    const factor = factorFilter.trim().toLowerCase();
    const instrument = instrumentFilter.trim().toLowerCase();
    return signals.filter((signal) => {
      if (factor && !signal.factor_id.toLowerCase().includes(factor)) return false;
      if (instrument && !signal.instrument_id.toLowerCase().includes(instrument)) {
        return false;
      }
      if (severityFilter && signal.severity !== severityFilter) return false;
      return true;
    });
  }, [factorFilter, instrumentFilter, severityFilter, signals]);

  const rendered = filtered.slice(0, RENDER_LIMIT);
  const lastEventId =
    signals.length > 0 ? signals[signals.length - 1].event_id : "无";

  return (
    <div className={styles.page} data-testid="signal-wall-page">
      <section className={styles.toolbar}>
        <label>
          因子
          <input
            data-testid="signal-factor-filter"
            value={factorFilter}
            onChange={(event) => setFactorFilter(event.target.value)}
            placeholder="carry_10y"
          />
        </label>
        <label>
          标的
          <input
            value={instrumentFilter}
            onChange={(event) => setInstrumentFilter(event.target.value)}
            placeholder="CN.IB.250016"
          />
        </label>
        <label>
          严重度
          <select
            data-testid="signal-severity-filter"
            value={severityFilter}
            onChange={(event) => setSeverityFilter(event.target.value)}
          >
            <option value="">全部</option>
            <option value="critical">critical</option>
            <option value="high">high</option>
            <option value="medium">medium</option>
            <option value="low">low</option>
          </select>
        </label>
        <div className={styles.statusStrip}>
          <span
            className={`${styles.badge} ${styles.badgeStrong}`}
            data-testid="signal-connection-state"
          >
            {connectionState}
          </span>
          <span className={styles.badge} data-testid="signal-total-count">
            {signals.length}
          </span>
          <span className={styles.badge} data-testid="signal-rendered-count">
            {rendered.length}
          </span>
          <span className={styles.badge} data-testid="signal-paint-p95">
            P95 {paintP95}ms
          </span>
        </div>
      </section>

      {error ? <ErrorState message={error} /> : null}

      <div className={styles.content}>
        <section className={styles.listPanel}>
          <div className={styles.listHeader}>
            <span>因子</span>
            <span>标的</span>
            <span>时间</span>
            <span>严重度</span>
            <span>延迟</span>
          </div>
          <div className={styles.listBody}>
            {rendered.length ? (
              rendered.map((signal) => (
                <div
                  key={signal.event_id}
                  className={`${styles.row} ${
                    selected?.event_id === signal.event_id ? styles.rowSelected : ""
                  }`}
                  data-testid="signal-row"
                  onClick={() => setSelected(signal)}
                >
                  <span>{signal.factor_id}</span>
                  <span>{signal.instrument_id}</span>
                  <span>{formatTime(signal.event_ts_ms)}</span>
                  <span
                    className={`${styles.severity} ${severityClass(signal.severity)}`}
                  >
                    {signal.severity}
                  </span>
                  <span>{signal.latency.source_to_gateway_ms}ms</span>
                </div>
              ))
            ) : (
              <div className={styles.empty}>无匹配信号</div>
            )}
          </div>
        </section>

        <aside className={styles.detailPanel} data-testid="signal-detail-panel">
          <h3>回溯详情</h3>
          {selected ? (
            <>
              <dl className={styles.detailGrid}>
                <dt>event_id</dt>
                <dd>{selected.event_id}</dd>
                <dt>last_event_id</dt>
                <dd>{lastEventId}</dd>
                <dt>channel</dt>
                <dd>{selected.channel}</dd>
                <dt>source_to_gateway_ms</dt>
                <dd>{selected.latency.source_to_gateway_ms}</dd>
                <dt>score</dt>
                <dd>{selected.score ?? "NA"}</dd>
              </dl>
              <pre>{JSON.stringify(selected.payload ?? {}, null, 2)}</pre>
            </>
          ) : (
            <div className={styles.empty}>选择一条信号查看回放上下文</div>
          )}
        </aside>
      </div>
    </div>
  );
}
