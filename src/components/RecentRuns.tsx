import type { RunInfo } from "../contracts/api";
import { StatusBadge } from "./common/StatusBadge";
import { EmptyState } from "./common/EmptyState";
import styles from "./RecentRuns.module.css";

interface RecentRunsProps {
  runs: RunInfo[];
  onSelectRun?: (runId: string) => void;
  selectedRunId?: string | null;
}

function formatMetric(key: string, value: number): string {
  if (key === "annual_return") return `${(value * 100).toFixed(2)}%`;
  if (key === "volatility") return `${(value * 100).toFixed(2)}%`;
  if (key === "sharpe") return value.toFixed(2);
  if (key === "calmar") return value.toFixed(2);
  if (key === "max_drawdown") return `${(value * 100).toFixed(2)}%`;
  if (key === "turnover") return value.toFixed(2);
  if (key === "cost_ratio") return `${(value * 100).toFixed(2)}%`;
  if (key === "unfilled_rate") return `${(value * 100).toFixed(2)}%`;
  return value.toFixed(4);
}

export function RecentRuns({
  runs,
  onSelectRun,
  selectedRunId,
}: RecentRunsProps) {
  return (
    <div className={styles.panel} data-testid="recent-runs">
      <h3 className={styles.title}>我的最近 run</h3>

      {runs.length === 0 ? (
        <EmptyState text="暂无回测记录" />
      ) : (
        <div className={styles.grid}>
          {runs.map((run) => {
            const annual =
              run.metrics.find((m) => m.key === "annual_return")?.value ?? 0;
            const dd =
              run.metrics.find((m) => m.key === "max_drawdown")?.value ?? 0;
            const sharpe =
              run.metrics.find((m) => m.key === "sharpe")?.value ?? 0;

            return (
              <button
                key={run.run_id}
                type="button"
                className={styles.card}
                onClick={() => onSelectRun?.(run.run_id)}
                aria-pressed={selectedRunId === run.run_id}
                data-testid="recent-run-card"
              >
                <div className={styles.cardHeader}>
                  <span className={styles.cardName}>
                    {run.strategy_id}@{run.strategy_version}
                  </span>
                  <StatusBadge status={run.status} />
                </div>
                <div className={styles.cardMeta}>
                  <span data-testid="recent-run-id" data-run-id={run.run_id}>
                    {run.run_id.slice(0, 12)}…
                  </span>
                </div>
                <div className={styles.cardMetrics}>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>年化</span>
                    <span
                      className={`${styles.metricValue} ${
                        annual >= 0 ? styles.positive : styles.negative
                      }`}
                    >
                      {formatMetric("annual_return", annual)}
                    </span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>最大回撤</span>
                    <span className={styles.metricValue}>
                      {formatMetric("max_drawdown", dd)}
                    </span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>Sharpe</span>
                    <span className={styles.metricValue}>
                      {formatMetric("sharpe", sharpe)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
