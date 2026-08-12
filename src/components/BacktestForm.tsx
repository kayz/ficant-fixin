import { useEffect, useMemo, useState, type FormEvent } from "react";
import type {
  JsonObject,
  RunSpecSubmit,
  StrategySummary,
  SubmitAck,
} from "../contracts/api";
import { api } from "../api/client";
import { useFicantLaunch } from "../ficant/LaunchContext";
import { InstrumentMultiSelect } from "./InstrumentMultiSelect";
import styles from "./BacktestForm.module.css";

interface BacktestFormProps {
  onSubmitted: (ack: SubmitAck) => void;
  initialStrategyRef?: StrategyRef | null;
  onStrategySelected?: (strategyId: string) => void;
}

export interface StrategyRef {
  strategy_id: string;
  version: number;
}

const TEMPLATES: {
  id: string;
  name: string;
  defaults: Partial<RunSpecSubmit>;
}[] = [
  {
    id: "ta_single",
    name: "单券均线交叉",
    defaults: {
      strategy: {
        strategy_id: "ta_single",
        version: 1,
        params: {
          fast_ma: 5,
          slow_ma: 10,
          signal_field: "yield_close",
          target_weight: 0.95,
        },
      },
      universe: ["CN.IB.250016"],
    },
  },
];

const FREQ_OPTIONS = ["1d", "5m", "1m"] as const;
const CALENDAR_OPTIONS = ["IB", "EXCH", "CFFEX"] as const;
const FILL_OPTIONS = ["next_quote", "next_bar_vwap"] as const;
const REINVEST_OPTIONS = ["DR007_MA20", "fixed:0.015", "fixed:0.025"] as const;
const FIXTURE_RANGE = {
  start: "2026-01-05",
  end: "2026-01-30",
} as const;

type StrategyOption = {
  key: string;
  strategy_id: string;
  version: number;
  name: string;
  origin: "builtin" | "ai" | "manual" | string;
  params: JsonObject;
  universe?: string[];
  templateId?: string;
};

function optionKey(strategyId: string, version: number): string {
  return `${strategyId}@${version}`;
}

function defaultsFromSchema(schema: JsonObject | undefined): JsonObject {
  const properties =
    schema?.properties && typeof schema.properties === "object"
      ? (schema.properties as Record<string, JsonObject>)
      : {};
  const defaults: JsonObject = {};
  for (const [key, meta] of Object.entries(properties)) {
    if (meta && Object.prototype.hasOwnProperty.call(meta, "default")) {
      defaults[key] = meta.default;
    }
  }
  return defaults;
}

function latestVersion(strategy: StrategySummary) {
  return [...strategy.versions].sort((a, b) => b.version - a.version)[0];
}

function optionFromSavedStrategy(strategy: StrategySummary): StrategyOption | null {
  const version = latestVersion(strategy);
  if (!version) return null;
  const params = defaultsFromSchema(version.params_schema);
  return {
    key: optionKey(strategy.strategy_id, version.version),
    strategy_id: strategy.strategy_id,
    version: version.version,
    name: strategy.name,
    origin: strategy.origin,
    params,
    universe: ["CN.IB.250016"],
  };
}

const BUILTIN_OPTIONS: StrategyOption[] = TEMPLATES.map((template) => ({
  key: optionKey(template.defaults.strategy?.strategy_id ?? template.id, 1),
  strategy_id: template.defaults.strategy?.strategy_id ?? template.id,
  version: template.defaults.strategy?.version ?? 1,
  name: template.name,
  origin: "builtin",
  params: (template.defaults.strategy?.params ?? {}) as JsonObject,
  universe: Array.isArray(template.defaults.universe)
    ? template.defaults.universe
    : ["CN.IB.250016"],
  templateId: template.id,
}));

export function BacktestForm({
  onSubmitted,
  initialStrategyRef,
  onStrategySelected,
}: BacktestFormProps) {
  const { hasScope } = useFicantLaunch();
  const canSubmit = hasScope("experiment:write");
  const [savedOptions, setSavedOptions] = useState<StrategyOption[]>([]);
  const strategyOptions = useMemo(
    () => [...BUILTIN_OPTIONS, ...savedOptions],
    [savedOptions],
  );
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [selectedStrategyKey, setSelectedStrategyKey] = useState(
    BUILTIN_OPTIONS[0].key,
  );
  const [strategyId, setStrategyId] = useState("ta_single");
  const [version, setVersion] = useState(1);
  const [paramsJson, setParamsJson] = useState(
    '{"fast_ma":5,"slow_ma":10,"signal_field":"yield_close","target_weight":0.95}',
  );
  const [selectedUniverse, setSelectedUniverse] = useState<string[]>([
    "CN.IB.250016",
  ]);
  const [useRules, setUseRules] = useState(false);
  const [rulesStr, setRulesStr] = useState("");
  const [rangeStart, setRangeStart] = useState("2026-01-05");
  const [rangeEnd, setRangeEnd] = useState("2026-01-30");
  const [freq, setFreq] = useState<"1d" | "5m" | "1m">("1d");
  const [calendar, setCalendar] = useState<"IB" | "EXCH" | "CFFEX">("CFFEX");
  const [fillModel, setFillModel] = useState<"next_quote" | "next_bar_vwap">(
    "next_quote",
  );
  const [reinvestRate, setReinvestRate] = useState("DR007_MA20");
  const [initCash, setInitCash] = useState(100_000_000);
  const [leverageCap, setLeverageCap] = useState(1.4);
  const [seed, setSeed] = useState(42);
  const [mode, setMode] = useState<"event" | "vector_quick">("event");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [strategyLoadError, setStrategyLoadError] = useState("");

  const applyStrategyOption = (
    option: StrategyOption,
    notify = true,
  ) => {
    setSelectedStrategyKey(option.key);
    setTemplateId(option.templateId ?? "");
    setStrategyId(option.strategy_id);
    setVersion(option.version);
    setParamsJson(JSON.stringify(option.params));
    if (option.universe?.length) {
      setSelectedUniverse(option.universe);
      setUseRules(false);
    }
    if (notify) {
      onStrategySelected?.(option.strategy_id);
    }
  };

  useEffect(() => {
    let cancelled = false;
    api
      .listStrategies()
      .then((list) => {
        if (cancelled) return;
        setSavedOptions(
          list.items
            .map(optionFromSavedStrategy)
            .filter((option): option is StrategyOption => option !== null),
        );
        setStrategyLoadError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setStrategyLoadError(
            err instanceof Error ? err.message : "加载策略列表失败",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!initialStrategyRef) return;
    const targetKey = optionKey(
      initialStrategyRef.strategy_id,
      initialStrategyRef.version,
    );
    const option = strategyOptions.find((item) => item.key === targetKey);
    if (option) {
      applyStrategyOption(option);
    }
  }, [initialStrategyRef?.strategy_id, initialStrategyRef?.version, strategyOptions]);

  const applyTemplate = (tid: string) => {
    const option = strategyOptions.find((item) => item.templateId === tid);
    if (option) applyStrategyOption(option);
  };

  const handleStrategySelect = (key: string) => {
    const option = strategyOptions.find((item) => item.key === key);
    if (option) applyStrategyOption(option);
  };

  const outOfCoverage =
    rangeStart < FIXTURE_RANGE.start || rangeEnd > FIXTURE_RANGE.end;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (!strategyOptions.some((option) => option.key === selectedStrategyKey)) {
      setError("请选择一个可回测策略");
      return;
    }

    // Parse params
    let params: Record<string, unknown> | undefined;
    try {
      params = JSON.parse(paramsJson);
      if (typeof params !== "object" || Array.isArray(params)) {
        throw new Error("params must be a JSON object");
      }
    } catch {
      setError("策略参数必须是合法 JSON 对象");
      return;
    }

    // Parse universe
    let universe: string[] | { rules: string[] };
    if (useRules) {
      const rules = rulesStr
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!rules.length) {
        setError("请输入至少一条标的筛选规则");
        return;
      }
      universe = { rules };
    } else {
      if (!selectedUniverse.length) {
        setError("请输入至少一个标的代码");
        return;
      }
      universe = selectedUniverse;
    }

    const spec: RunSpecSubmit = {
      strategy: {
        strategy_id: strategyId,
        version,
        params,
      },
      universe,
      range: { start: rangeStart, end: rangeEnd },
      clock: { master_calendar: calendar, freq },
      execution: {
        fill_model: fillModel,
        reinvest_rate: reinvestRate,
      },
      accounts: { init_cash: initCash, leverage_cap: leverageCap },
      mode,
      seed,
      artifacts: { keep_orders: true, keep_positions: "daily" },
    };

    setSubmitting(true);
    try {
      const ack = await api.submitBacktest(spec);
      onSubmitted(ack);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "提交失败，请检查参数后重试",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className={styles.form}
      onSubmit={handleSubmit}
      data-testid="backtest-form"
    >
      <div className={styles.header}>
        <h2 className={styles.title}>新建回测</h2>
      </div>

      {/* Template selector */}
      <div className={styles.row}>
        <label className={styles.label}>模板</label>
        <div className={styles.templateRow}>
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${styles.templateChip} ${
                templateId === t.id ? styles.templateChipActive : ""
              }`}
              onClick={() => applyTemplate(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Strategy */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>策略</legend>
        <div className={styles.grid2}>
          <div>
            <label className={styles.label}>可回测策略</label>
            <select
              className={styles.select}
              value={selectedStrategyKey}
              onChange={(e) => handleStrategySelect(e.target.value)}
              data-testid="strategy-select"
            >
              {strategyOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.name} ({option.strategy_id}@{option.version})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={styles.label}>版本</label>
            <input
              className={styles.input}
              type="number"
              min={1}
              value={version}
              disabled
              required
              data-testid="strategy-version-input"
            />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label className={styles.label}>Strategy ID</label>
          <input
            className={styles.input}
            value={strategyId}
            disabled
            required
            data-testid="strategy-id-input"
          />
        </div>
        <div className={styles.grid2} style={{ marginTop: 10 }}>
          <div>
            <label className={styles.label}>参数 (JSON)</label>
            <textarea
              className={styles.textarea}
              rows={4}
              value={paramsJson}
              onChange={(e) => setParamsJson(e.target.value)}
              data-testid="params-input"
            />
          </div>
          <div>
            <label className={styles.label}>随机种子</label>
            <input
              className={styles.input}
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value))}
              data-testid="seed-input"
            />
          </div>
        </div>
        {strategyLoadError ? (
          <div className={styles.rangeWarning}>{strategyLoadError}</div>
        ) : null}
      </fieldset>

      {/* Universe */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>标的池</legend>
        <div className={styles.modeToggle}>
          <button
            type="button"
            className={`${styles.toggleBtn} ${!useRules ? styles.toggleBtnActive : ""}`}
            onClick={() => setUseRules(false)}
          >
            代码列表
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${useRules ? styles.toggleBtnActive : ""}`}
            onClick={() => setUseRules(true)}
          >
            筛选规则
          </button>
        </div>
        {useRules ? (
          <textarea
            className={styles.textarea}
            rows={3}
            placeholder={'asset_class = BOND\nremaining_maturity between 1y and 10y'}
            value={rulesStr}
            onChange={(e) => setRulesStr(e.target.value)}
          />
        ) : (
          <InstrumentMultiSelect
            value={selectedUniverse}
            onChange={setSelectedUniverse}
            placeholder="输入代码或简称，添加回测标的"
            testId="instrument-multiselect"
            inputTestId="universe-input"
          />
        )}
      </fieldset>

      {/* Range */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>回测区间</legend>
        <div className={styles.grid2}>
          <div>
            <label className={styles.label}>开始日期</label>
            <input
              className={styles.input}
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              required
              data-testid="range-start"
            />
          </div>
          <div>
            <label className={styles.label}>结束日期</label>
            <input
              className={styles.input}
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              required
              data-testid="range-end"
            />
          </div>
        </div>
        {outOfCoverage ? (
          <div className={styles.rangeWarning} data-testid="coverage-warning">
            当前 mock 数据仅覆盖 {FIXTURE_RANGE.start} 至 {FIXTURE_RANGE.end}
            ，提交后结果可能缺失。
          </div>
        ) : null}
      </fieldset>

      {/* Clock + Execution + Accounts */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>执行设置</legend>
        <div className={styles.grid3}>
          <div>
            <label className={styles.label}>频率</label>
            <select
              className={styles.select}
              value={freq}
              onChange={(e) =>
                setFreq(e.target.value as "1d" | "5m" | "1m")
              }
            >
              {FREQ_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={styles.label}>交易日历</label>
            <select
              className={styles.select}
              value={calendar}
              data-testid="calendar-select"
              onChange={(e) =>
                setCalendar(e.target.value as "IB" | "EXCH" | "CFFEX")
              }
            >
              {CALENDAR_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={styles.label}>撮合模型</label>
            <select
              className={styles.select}
              value={fillModel}
              data-testid="fill-model-select"
              onChange={(e) =>
                setFillModel(e.target.value as "next_quote" | "next_bar_vwap")
              }
            >
              {FILL_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={styles.label}>再投资利率</label>
            <select
              className={styles.select}
              value={reinvestRate}
              onChange={(e) => setReinvestRate(e.target.value)}
            >
              {REINVEST_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={styles.label}>初始资金</label>
            <input
              className={styles.input}
              type="number"
              min={1}
              value={initCash}
              onChange={(e) => setInitCash(Number(e.target.value))}
            />
          </div>
          <div>
            <label className={styles.label}>杠杆上限</label>
            <input
              className={styles.input}
              type="number"
              min={1}
              step={0.1}
              value={leverageCap}
              onChange={(e) => setLeverageCap(Number(e.target.value))}
            />
          </div>
        </div>
      </fieldset>

      {/* Advanced */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>高级</legend>
        <div className={styles.grid3}>
          <div>
            <label className={styles.label}>模式</label>
            <select
              className={styles.select}
              value={mode}
              onChange={(e) =>
                setMode(e.target.value as "event" | "vector_quick")
              }
            >
              <option value="event">event</option>
              <option value="vector_quick">vector_quick</option>
            </select>
          </div>
        </div>
      </fieldset>

      {error && (
        <div className={styles.formError}>
          <span>{error}</span>
        </div>
      )}

      {!canSubmit && (
        <div className={styles.readonlyNote} data-testid="viewer-readonly-note">
          viewer 只读账号不能提交回测
        </div>
      )}

      <button
        className={styles.submitBtn}
        type="submit"
        disabled={submitting || !canSubmit}
        data-testid="submit-backtest"
      >
        {submitting ? "提交中…" : "提交回测"}
      </button>
    </form>
  );
}
