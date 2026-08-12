import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { ColumnarFrame, FactorSummary } from "../contracts/api";
import { InstrumentMultiSelect } from "./InstrumentMultiSelect";
import styles from "./FactorEditor.module.css";

const DEFAULT_META = `id: carry_trial
name: Carry Trial
version: 1
universe:
  - CN.IB.250016
outputs:
  - value
  - score
  - signal
  - calc_ts`;

const DEFAULT_CODE = `from factor_runtime import Factor


class CarryTrial(Factor):
    def on_batch(self, context, instruments, start, end):
        return [
            {
                "instrument_id": instrument,
                "value": 0.01,
                "score": 1.0,
                "signal": 1,
                "calc_ts": end,
            }
            for instrument in instruments
        ]`;

interface FactorEditorProps {
  onChanged?: () => void;
}

export function FactorEditor({ onChanged }: FactorEditorProps) {
  const [factors, setFactors] = useState<FactorSummary[]>([]);
  const [name, setName] = useState("carry_trial");
  const [meta, setMeta] = useState(DEFAULT_META);
  const [code, setCode] = useState(DEFAULT_CODE);
  const [instruments, setInstruments] = useState<string[]>(["CN.IB.250016"]);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [trialStatus, setTrialStatus] = useState("等待试算");
  const [activationStatus, setActivationStatus] = useState("未激活");
  const [values, setValues] = useState<ColumnarFrame | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .listFactors({ visibility: "mine" })
      .then((result) => {
        if (!cancelled) setFactors(result.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setFactors([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signalRows = useMemo(() => {
    if (!values) return [];
    const instrumentIdx = values.columns.indexOf("instrument_id");
    const signalIdx = values.columns.indexOf("signal");
    const valueIdx = values.columns.indexOf("value");
    return values.rows.map((row) => ({
      instrument: String(row[instrumentIdx] ?? "--"),
      signal: Number(row[signalIdx] ?? 0),
      value: Number(row[valueIdx] ?? 0),
    }));
  }, [values]);

  const runTrial = async () => {
    setBusy(true);
    setTrialStatus("试算中");
    setActivationStatus("未激活");
    try {
      const created = await api.createFactor({
        name,
        description: "Fixin Classic factor trial",
        visibility: "tenant",
      });
      const factorVersion = await api.createFactorVersion(created.factor_id, {
        code,
        meta_yaml: meta,
        changelog: "trial from factor editor",
      });
      await api.testFactorVersion(created.factor_id, factorVersion.version);
      await api.updateFactorSubscription(created.factor_id, {
        version: factorVersion.version,
        instrument_ids: instruments,
      });
      const frame = await api.getFactorValues(created.factor_id, {
        version: factorVersion.version,
        instruments,
      });
      setFactorId(created.factor_id);
      setVersion(factorVersion.version);
      setValues(frame);
      setTrialStatus("试算通过");
      setFactors((prev) => [
        ...prev.filter((item) => item.factor_id !== created.factor_id),
        {
          factor_id: created.factor_id,
          name,
          description: "Fixin Classic factor trial",
          visibility: "tenant",
          active_version: null,
        },
      ]);
      onChanged?.();
    } catch (err) {
      setTrialStatus(err instanceof Error ? err.message : "试算失败");
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    if (!factorId || version === null) return;
    setBusy(true);
    try {
      await api.activateFactorVersion(factorId, version);
      setActivationStatus(`已激活 ${factorId}@${version}`);
    } catch (err) {
      setActivationStatus(err instanceof Error ? err.message : "激活失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.page} data-testid="factor-editor-page">
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>因子编辑</h2>
            <p>批量 on_batch 因子，先试算再激活。</p>
          </div>
          <span className={styles.badge}>Python</span>
        </div>
        <label className={styles.field}>
          <span>因子名称</span>
          <input
            data-testid="factor-name-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Meta YAML</span>
          <textarea
            data-testid="factor-meta-input"
            value={meta}
            onChange={(event) => setMeta(event.target.value)}
            rows={8}
          />
        </label>
        <div className={styles.field}>
          <span>因子代码</span>
          <textarea
            className={styles.codeEditor}
            data-testid="factor-code-editor"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            rows={16}
            spellCheck={false}
          />
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>试算闸门</h2>
            <p>试算报错或全 NaN 时不能进入激活。</p>
          </div>
        </div>
        <InstrumentMultiSelect
          value={instruments}
          onChange={setInstruments}
          placeholder="输入代码或简称，准备试算标的"
        />
        <div className={styles.actions}>
          <button
            type="button"
            data-testid="factor-trial-button"
            onClick={runTrial}
            disabled={busy || !name.trim() || instruments.length === 0}
          >
            试算
          </button>
          <button
            type="button"
            data-testid="factor-activate-button"
            onClick={activate}
            disabled={busy || trialStatus !== "试算通过" || !factorId}
          >
            激活
          </button>
        </div>
        <div className={styles.statusLine}>
          <span data-testid="factor-trial-status">{trialStatus}</span>
          <span data-testid="factor-activation-status">{activationStatus}</span>
        </div>
        <div className={styles.signalChart} data-testid="factor-signal-chart">
          {signalRows.length === 0 ? (
            <span className={styles.empty}>等待试算结果</span>
          ) : (
            signalRows.map((row) => (
              <div key={row.instrument} className={styles.signalRow}>
                <span>{row.instrument}</span>
                <span>{row.value.toFixed(4)}</span>
                <strong>{row.signal > 0 ? "LONG" : "FLAT"}</strong>
              </div>
            ))
          )}
        </div>
        <div className={styles.factorList}>
          {factors.map((factor) => (
            <div key={factor.factor_id} className={styles.factorItem}>
              <span>{factor.name}</span>
              <code>{factor.factor_id}</code>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
