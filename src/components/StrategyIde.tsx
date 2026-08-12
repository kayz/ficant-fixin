import { useState } from "react";
import { api } from "../api/client";
import type { AiDraftEvent, StrategySaveResult } from "../contracts/api";
import type { StrategyRef } from "./BacktestForm";
import { InstrumentMultiSelect } from "./InstrumentMultiSelect";
import styles from "./StrategyIde.module.css";

const DEFAULT_REQUEST =
  "用 factor_id carry_trial 生成 factor_signal 策略，正信号开仓，非正信号空仓";

interface StrategyIdeProps {
  onBacktestSavedStrategy?: (strategy: StrategyRef) => void;
  onSaved?: () => void;
}

function extractFactorId(input: string): string {
  const fromCode = input.match(/factor_id["']?\s*[:,=]\s*["']([a-zA-Z0-9_-]+)/i);
  if (fromCode?.[1]) return fromCode[1];
  const fromPrompt = input.match(/factor[_ -]id\s+([a-zA-Z0-9_-]+)/i);
  return fromPrompt?.[1] ?? "carry_trial";
}

export function StrategyIde({
  onBacktestSavedStrategy,
  onSaved,
}: StrategyIdeProps) {
  const [request, setRequest] = useState(DEFAULT_REQUEST);
  const [universe, setUniverse] = useState<string[]>(["CN.IB.250016"]);
  const [events, setEvents] = useState<AiDraftEvent[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState("未保存");
  const [saved, setSaved] = useState<StrategySaveResult | null>(null);

  const generate = async () => {
    setBusy(true);
    setEvents([]);
    setSaveStatus("未保存");
    setSaved(null);
    try {
      const nextEvents = await api.createAiDraft({
        nl_request: request,
        template_hint: "factor_combo",
        universe_hint: universe,
        session_id: "r2b-web",
      });
      setEvents(nextEvents);
      const codeEvent = nextEvents.find((event) => event.event === "code");
      const nextCode = codeEvent?.data.code;
      if (typeof nextCode === "string") {
        setCode(nextCode);
      }
    } catch (err) {
      setEvents([
        {
          event: "error",
          data: { text: err instanceof Error ? err.message : "AI 生成失败" },
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const factorId = extractFactorId(`${code}\n${request}`);
      const result = await api.saveStrategy({
        name: "AI factor_signal draft",
        code,
        params_schema: {
          type: "object",
          properties: {
            factor_id: { type: "string", default: factorId },
            long_weight: { type: "number", default: 0.95 },
            short_weight: { type: "number", default: 0.0 },
          },
        },
        origin: "ai",
      });
      setSaved(result);
      setSaveStatus(`已保存 ${result.strategy_id}@${result.version}`);
      onSaved?.();
    } catch (err) {
      setSaveStatus(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };

  const openBacktest = () => {
    if (!saved) return;
    onBacktestSavedStrategy?.(saved);
  };

  return (
    <div className={styles.page} data-testid="strategy-ide-page">
      <section className={styles.editorPanel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>策略 IDE</h2>
            <p>AI 草稿确认后保存为策略版本。</p>
          </div>
          <span className={styles.badge}>origin=ai</span>
        </div>
        <pre className={styles.codeEditor} data-testid="strategy-code-editor">
          {code || "等待 AI 生成策略代码"}
        </pre>
        <div className={styles.footerActions}>
          <button
            type="button"
            data-testid="strategy-save-button"
            onClick={save}
            disabled={busy || !code.trim()}
          >
            保存策略
          </button>
          <button
            type="button"
            data-testid="save-and-backtest-button"
            onClick={openBacktest}
            disabled={!saved || !onBacktestSavedStrategy}
          >
            保存后一键回测
          </button>
          <span data-testid="strategy-save-status">{saveStatus}</span>
        </div>
      </section>

      <aside className={styles.sidebar} data-testid="ai-sidebar">
        <div className={styles.panelHeader}>
          <div>
            <h2>AI 侧栏</h2>
            <p>SSE 事件流：token / code / check / dryrun / done。</p>
          </div>
        </div>
        <label className={styles.field}>
          <span>自然语言需求</span>
          <textarea
            data-testid="ai-request-input"
            value={request}
            onChange={(event) => setRequest(event.target.value)}
            rows={5}
          />
        </label>
        <InstrumentMultiSelect
          value={universe}
          onChange={setUniverse}
          placeholder="输入代码或简称，作为策略上下文"
          testId="ai-instrument-selector"
        />
        <button
          type="button"
          className={styles.generateButton}
          data-testid="ai-generate-button"
          onClick={generate}
          disabled={busy || !request.trim()}
        >
          生成草稿
        </button>
        <div className={styles.eventList}>
          {events.map((event, index) => (
            <div
              key={`${event.event}-${index}`}
              className={styles.eventItem}
              data-testid={`ai-event-${event.event}`}
            >
              <span>{event.event}</span>
              <code>{JSON.stringify(event.data)}</code>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
