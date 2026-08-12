import { useEffect, useRef, useState } from "react";
import * as echarts from "../charts/echarts";
import type {
  AttributionGroupBy,
  AttributionWaterfall,
  RunComparison,
  RunInfo,
  TaskInfo,
} from "../contracts/api";
import { api } from "../api/client";
import { LoadingState } from "./common/LoadingState";
import { EmptyState } from "./common/EmptyState";
import { ErrorState } from "./common/ErrorState";
import styles from "./NavChart.module.css";

interface NavChartProps {
  task: TaskInfo | null;
  runId?: string | null;
}

function runIdFromTask(task: TaskInfo): string | undefined {
  return task.related?.run_id ?? task.run_id;
}

const ATTRIBUTION_GROUPS: { key: AttributionGroupBy; label: string }[] = [
  { key: "total", label: "总计" },
  { key: "month", label: "月份" },
  { key: "instrument", label: "券种" },
];

const ATTRIBUTION_LABELS: Record<string, string> = {
  carry: "Carry",
  rolldown: "Roll-down",
  rate_pnl: "Rates",
  spread_pnl: "Spread",
  residual: "Residual",
};

function formatNumber(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 1000) {
    return n.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
  }
  return n.toLocaleString("zh-CN", { maximumFractionDigits: 4 });
}

function parseRunIds(input: string, fallback: string): string[] {
  const ids = input
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(ids.length ? ids : [fallback])).slice(0, 5);
}

export function NavChart({ task, runId: selectedRunId }: NavChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const comparisonChartRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const comparisonInstanceRef = useRef<echarts.ECharts | null>(null);
  const [run, setRun] = useState<RunInfo | null>(null);
  const [attributionGroupby, setAttributionGroupby] =
    useState<AttributionGroupBy>("total");
  const [attribution, setAttribution] =
    useState<AttributionWaterfall | null>(null);
  const [comparison, setComparison] = useState<RunComparison | null>(null);
  const [compareInput, setCompareInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attributionError, setAttributionError] = useState<string | null>(null);
  const [comparisonError, setComparisonError] = useState<string | null>(null);

  const taskRunId =
    task && task.status === "succeeded" ? runIdFromTask(task) : undefined;
  const activeRunId = selectedRunId ?? taskRunId;

  // Fetch run info when task succeeds or a run is selected directly.
  useEffect(() => {
    if (!activeRunId) {
      setRun(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const r = await api.getRun(activeRunId);
        if (!cancelled) setRun(r);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "加载 Run 数据失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeRunId]);

  useEffect(() => {
    if (run) {
      setCompareInput(run.run_id);
    }
  }, [run]);

  useEffect(() => {
    if (!run) return;
    let cancelled = false;
    setAttributionError(null);

    (async () => {
      try {
        const data = await api.getAttribution(run.run_id, attributionGroupby);
        if (!cancelled) setAttribution(data);
      } catch (err) {
        if (!cancelled) {
          setAttribution(null);
          setAttributionError(
            err instanceof Error ? err.message : "加载归因数据失败",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [run, attributionGroupby]);

  useEffect(() => {
    if (!run || !compareInput.trim()) return;
    let cancelled = false;
    setComparisonError(null);
    const runIds = parseRunIds(compareInput, run.run_id);

    (async () => {
      try {
        const data = await api.compareRuns(runIds);
        if (!cancelled) setComparison(data);
      } catch (err) {
        if (!cancelled) {
          setComparison(null);
          setComparisonError(
            err instanceof Error ? err.message : "加载对比数据失败",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [run, compareInput]);

  // Fetch and render chart
  useEffect(() => {
    if (!run || !chartRef.current) return;

    let cancelled = false;
    const chart = echarts.init(chartRef.current, undefined, {
      locale: "ZH",
      renderer: "canvas",
    });
    instanceRef.current = chart;

    (async () => {
      try {
        const series = await api.getSeries(run.run_id, "nav");
        if (cancelled) return;

        const tsData: string[] = [];
        const navData: number[] = [];
        const benchData: number[] = [];

        // Find column indices
        const tsIdx = series.columns.indexOf("ts");
        const navIdx = series.columns.indexOf("nav");
        const benchIdx = series.columns.indexOf("benchmark");

        for (const row of series.rows) {
          tsData.push(String(row[tsIdx] ?? ""));
          navData.push(Number(row[navIdx] ?? 0));
          if (benchIdx >= 0) benchData.push(Number(row[benchIdx] ?? 0));
        }

        chart.setOption({
          animation: true,
          tooltip: {
            trigger: "axis",
            backgroundColor: "#fff",
            borderColor: "#e3e8f0",
            textStyle: {
              color: "#1e2a3a",
              fontSize: 12,
              fontFamily:
                '"IBM Plex Mono","Consolas",monospace',
            },
          },
          legend: {
            data: ["净值", "基准"],
            bottom: 0,
            textStyle: { color: "#5b6b82", fontSize: 11 },
          },
          grid: {
            left: 48,
            right: 16,
            top: 12,
            bottom: 32,
          },
          xAxis: {
            type: "category",
            data: tsData,
            axisLine: { lineStyle: { color: "#e3e8f0" } },
            axisTick: { show: false },
            axisLabel: {
              color: "#8896aa",
              fontSize: 10,
              formatter: (value: string) => {
                // Show year-month only, thinning labels
                const d = value.slice(0, 7);
                return d;
              },
            },
          },
          yAxis: {
            type: "value",
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { lineStyle: { color: "#eef1f6" } },
            axisLabel: {
              color: "#8896aa",
              fontSize: 10,
              formatter: (value: number) => value.toFixed(2),
            },
          },
          series: [
            {
              name: "净值",
              type: "line",
              data: navData,
              smooth: true,
              symbol: "none",
              lineStyle: { color: "#2450c8", width: 1.5 },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "rgba(36,80,200,0.12)" },
                  { offset: 1, color: "rgba(36,80,200,0.0)" },
                ]),
              },
            },
            ...(benchData.length > 0
              ? [
                  {
                    name: "基准",
                    type: "line" as const,
                    data: benchData,
                    smooth: true,
                    symbol: "none",
                    lineStyle: { color: "#8896aa", width: 1, type: "dashed" as const },
                  },
                ]
              : []),
          ],
        });
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "加载NAV序列失败",
          );
      }
    })();

    const handleResize = () => chart.resize();
    window.addEventListener("resize", handleResize);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", handleResize);
      chart.dispose();
      instanceRef.current = null;
    };
  }, [run]);

  useEffect(() => {
    if (!comparison || !comparisonChartRef.current) return;

    let cancelled = false;
    const chart = echarts.init(comparisonChartRef.current, undefined, {
      locale: "ZH",
      renderer: "canvas",
    });
    comparisonInstanceRef.current = chart;

    const columns = comparison.nav.columns;
    const runColumns = columns.slice(1);
    const tsData = comparison.nav.rows.map((row) => String(row[0] ?? ""));
    const chartSeries = runColumns.map((runId, index) => ({
      name: runId,
      type: "line" as const,
      data: comparison.nav.rows.map((row) => Number(row[index + 1] ?? 0)),
      smooth: true,
      symbol: "none",
      lineStyle: { width: index === 0 ? 1.8 : 1.2 },
    }));

    if (!cancelled) {
      chart.setOption({
        animation: true,
        tooltip: { trigger: "axis" },
        legend: {
          data: runColumns,
          bottom: 0,
          textStyle: { color: "#5b6b82", fontSize: 10 },
        },
        grid: { left: 44, right: 12, top: 8, bottom: 30 },
        xAxis: {
          type: "category",
          data: tsData,
          axisLabel: { color: "#8896aa", fontSize: 10 },
          axisTick: { show: false },
          axisLine: { lineStyle: { color: "#e3e8f0" } },
        },
        yAxis: {
          type: "value",
          axisLabel: {
            color: "#8896aa",
            fontSize: 10,
            formatter: (value: number) => value.toFixed(2),
          },
          splitLine: { lineStyle: { color: "#eef1f6" } },
        },
        series: chartSeries,
      });
    }

    const handleResize = () => chart.resize();
    window.addEventListener("resize", handleResize);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", handleResize);
      chart.dispose();
      comparisonInstanceRef.current = null;
    };
  }, [comparison]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      comparisonInstanceRef.current?.dispose();
    };
  }, []);

  // Render states
  if (!activeRunId) {
    return (
      <div className={styles.panel} data-testid="nav-chart">
        <h3 className={styles.title}>净值曲线</h3>
        <EmptyState text="任务完成后将显示净值曲线" />
      </div>
    );
  }

  const attributionGroups = Array.from(
    new Set(attribution?.items.map((item) => item.group) ?? []),
  );
  const metricColumns = comparison?.metrics.columns ?? [];
  const metricRows = comparison?.metrics.rows ?? [];

  return (
    <div className={styles.panel} data-testid="nav-chart">
      <div className={styles.header}>
        <h3 className={styles.title}>净值曲线</h3>
        {run && (
          <span className={styles.strategyLabel}>
            {run.strategy_id}@{run.strategy_version}
          </span>
        )}
      </div>

      {loading && !run && <LoadingState text="加载净值数据…" />}
      {error && <ErrorState message={error} />}

      <div
        ref={chartRef}
        className={styles.chart}
        style={{ display: run && !error ? "block" : "none" }}
        data-testid="nav-chart-canvas"
      />

      {run && (
        <div className={styles.report} data-testid="report-panel">
          <div className={styles.reportHeader}>
            <span>报告指标</span>
            <span
              className={styles.reproBadge}
              data-testid="reproducible-badge"
              data-value={String(run.reproducible)}
            >
              {run.reproducible ? "可复现" : "不可复现"}
            </span>
          </div>
          <div className={styles.metricsGrid}>
            {run.metrics.map((metric) => (
              <div key={metric.key} className={styles.metricRow}>
                <span className={styles.metricKey}>{metric.key}</span>
                <span
                  className={styles.metricValue}
                  data-testid={`metric-${metric.key}`}
                  data-value={String(metric.value)}
                >
                  {String(metric.value)}
                </span>
              </div>
            ))}
          </div>
          <div className={styles.fingerprintGrid}>
            {(["strategy_ref", "data_ref", "env_ref", "engine_ref"] as const).map(
              (key) => (
                <div key={key} className={styles.fingerprintRow}>
                  <span className={styles.metricKey}>{key}</span>
                  <span
                    className={styles.fingerprintValue}
                    data-testid={`fingerprint-${key}`}
                  >
                    {run.fingerprint[key]}
                  </span>
                </div>
              ),
            )}
          </div>
          <div className={styles.checkReport} data-testid="check-report">
            <div className={styles.checkReportTitle}>回测后检查报告</div>
            {run.check_report?.blocks?.length ? (
              <div className={styles.checkReportGrid}>
                {run.check_report.blocks.map((block) => (
                  <div
                    key={block.key}
                    className={styles.checkReportBlock}
                    data-testid={`check-report-${block.key}`}
                    data-status={block.status}
                  >
                    <div className={styles.checkReportBlockHeader}>
                      <span>{block.title}</span>
                      <span className={styles.checkStatus}>{block.status}</span>
                    </div>
                    <div className={styles.checkSummary}>{block.summary}</div>
                    {block.detail ? (
                      <div className={styles.checkDetail}>{block.detail}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="后端未返回检查报告" />
            )}
          </div>
          <div className={styles.attribution} data-testid="attribution-waterfall">
            <div className={styles.sectionHeader}>
              <div className={styles.checkReportTitle}>收益归因</div>
              <div className={styles.segmented}>
                {ATTRIBUTION_GROUPS.map((group) => (
                  <button
                    key={group.key}
                    type="button"
                    className={styles.segmentButton}
                    aria-pressed={attributionGroupby === group.key}
                    data-testid={`attribution-groupby-${group.key}`}
                    onClick={() => setAttributionGroupby(group.key)}
                  >
                    {group.label}
                  </button>
                ))}
              </div>
            </div>
            {attributionError ? (
              <ErrorState message={attributionError} />
            ) : attribution?.items.length ? (
              <div className={styles.waterfallGrid}>
                {attributionGroups.map((group) => (
                  <div key={group} className={styles.waterfallGroup}>
                    <div className={styles.waterfallGroupTitle}>{group}</div>
                    {attribution.items
                      .filter((item) => item.group === group)
                      .map((item) => (
                        <div
                          key={`${item.group}-${item.key}`}
                          className={styles.waterfallRow}
                          data-testid={`attribution-bucket-${item.key}`}
                          data-status={item.status ?? "ok"}
                        >
                          <span className={styles.metricKey}>
                            {ATTRIBUTION_LABELS[item.key] ?? item.key}
                          </span>
                          <span className={styles.metricValue}>
                            {formatNumber(item.value)}
                          </span>
                        </div>
                      ))}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="暂无归因数据" />
            )}
          </div>
          <div className={styles.comparison} data-testid="run-comparison">
            <div className={styles.sectionHeader}>
              <div className={styles.checkReportTitle}>多运行对比</div>
              <input
                className={styles.compareInput}
                value={compareInput}
                onChange={(event) => setCompareInput(event.target.value)}
                aria-label="对比 run_id"
                data-testid="comparison-run-ids"
              />
            </div>
            {comparisonError ? (
              <ErrorState message={comparisonError} />
            ) : comparison ? (
              <>
                <div className={styles.comparisonTable}>
                  <div className={styles.comparisonHeader}>
                    {metricColumns.map((column) => (
                      <span key={column}>{column}</span>
                    ))}
                  </div>
                  {metricRows.map((row) => {
                    const key = String(row[0] ?? "");
                    return (
                      <div
                        key={key}
                        className={styles.comparisonRow}
                        data-testid={`comparison-metric-${key}`}
                      >
                        {row.map((cell, index) => (
                          <span key={`${key}-${index}`}>
                            {index === 0 ? String(cell) : formatNumber(cell)}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div
                  ref={comparisonChartRef}
                  className={styles.comparisonChart}
                  data-testid="comparison-nav-overlay"
                />
              </>
            ) : (
              <EmptyState text="暂无对比数据" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
