import { useEffect, useRef, useState } from "react";
import * as echarts from "../charts/echarts";
import type { ColumnarFrame, InstrumentBrief } from "../contracts/api";
import { api } from "../api/client";
import { EmptyState } from "./common/EmptyState";
import { ErrorState } from "./common/ErrorState";
import styles from "./DataCatalog.module.css";

type InstrumentWithRuntimeStatics = InstrumentBrief & {
  statics?: Record<string, unknown>;
  static?: Record<string, unknown>;
};

function staticsOf(item: InstrumentWithRuntimeStatics): Record<string, unknown> {
  return item.static ?? item.statics ?? {};
}

function formatDateFromTs(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return new Date(n).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
}

export function DataCatalog() {
  const [query, setQuery] = useState("250016");
  const [items, setItems] = useState<InstrumentWithRuntimeStatics[]>([]);
  const [selected, setSelected] = useState<InstrumentWithRuntimeStatics | null>(null);
  const [frame, setFrame] = useState<ColumnarFrame | null>(null);
  const [error, setError] = useState("");
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.listInstruments({ q: query, limit: 8 });
        if (!cancelled) setItems((result.items ?? []) as InstrumentWithRuntimeStatics[]);
      } catch (err) {
        if (!cancelled) {
          setItems([]);
          setError(err instanceof Error ? err.message : "加载数据目录失败");
        }
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setError("");
    (async () => {
      try {
        const data = await api.getDataset(selected.instrument_id, "bar", {
          from: "2026-01-05",
          to: "2026-01-30",
          freq: "1d",
        });
        if (!cancelled) setFrame(data);
      } catch (err) {
        if (!cancelled) {
          setFrame(null);
          setError(err instanceof Error ? err.message : "加载行情数据失败");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  useEffect(() => {
    if (!frame || !chartRef.current) return;
    const chart = echarts.init(chartRef.current, undefined, { renderer: "canvas" });
    const tsIdx = frame.columns.indexOf("ts");
    const yieldIdx = frame.columns.indexOf("yield_close");
    const closeIdx = frame.columns.indexOf("close");
    const x = frame.rows.map((row) => formatDateFromTs(row[tsIdx]));
    const y = frame.rows.map((row) => Number(row[yieldIdx >= 0 ? yieldIdx : closeIdx] ?? 0));
    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis" },
      grid: { left: 42, right: 10, top: 10, bottom: 28 },
      xAxis: { type: "category", data: x },
      yAxis: { type: "value" },
      series: [{ name: "收益率", type: "line", data: y, symbol: "circle" }],
    });
    const resize = () => chart.resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      chart.dispose();
    };
  }, [frame]);

  const firstTs = frame?.rows[0]?.[frame.columns.indexOf("ts")];
  const lastTs = frame?.rows[frame.rows.length - 1]?.[frame.columns.indexOf("ts")];

  return (
    <section className={styles.panel} data-testid="data-catalog">
      <div className={styles.header}>
        <h3 className={styles.title}>数据目录</h3>
        <input
          className={styles.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid="data-search"
        />
      </div>

      {error && <ErrorState message={error} />}

      <div className={styles.results}>
        {items.length === 0 ? (
          <EmptyState text="无匹配标的" />
        ) : (
          items.map((item) => {
            const s = staticsOf(item);
            return (
              <button
                key={item.instrument_id}
                type="button"
                className={styles.row}
                data-testid={`instrument-row-${item.instrument_id}`}
                onClick={() => setSelected(item)}
              >
                <span className={styles.code}>{item.instrument_id}</span>
                <span className={styles.name}>{item.name}</span>
                <span className={styles.staticText} data-testid="instrument-static">
                  票面 {String(s.coupon_rate ?? "-")} · 到期 {String(s.maturity_date ?? "-")}
                </span>
              </button>
            );
          })
        )}
      </div>

      {selected && (
        <div className={styles.detail}>
          <div className={styles.coverage} data-testid="dataset-coverage">
            {frame && frame.rows.length > 0
              ? `${formatDateFromTs(firstTs)} - ${formatDateFromTs(lastTs)} 北京时间`
              : "等待行情数据"}
          </div>
          <div ref={chartRef} className={styles.chart} data-testid="dataset-chart" />
        </div>
      )}
    </section>
  );
}
