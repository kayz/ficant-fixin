import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "../charts/echarts";
import { api } from "../api/client";
import type {
  ColumnarFrame,
  StudyInfo,
  StudySpecSubmit,
  TrialInfo,
} from "../contracts/api";
import { ErrorState } from "./common/ErrorState";
import styles from "./OptimizerPage.module.css";

interface OptimizerPageProps {
  onOpenRun: (runId: string) => void;
  onStudyCompleted?: (study: StudyInfo, trials: TrialInfo[]) => void;
}

function baseSpec(oosRatio: number, walkForward: { train: string; test: string; step: string }): StudySpecSubmit {
  return {
    base_runspec: {
      strategy: {
        strategy_id: "ta_single",
        version: 1,
        params: { window: 10, threshold: 1.0 },
      },
      universe: ["CN.IB.250016"],
      range: { start: "2024-01-02", end: "2026-06-30" },
      clock: { master_calendar: "IB", freq: "1d" },
    },
    space: {
      window: { type: "int", low: 10, high: 20, step: 10 },
      threshold: { type: "float", low: 0.8, high: 1.2 },
    },
    algo: "grid",
    max_trials: 4,
    objective: "calmar",
    validation: {
      oos_ratio: oosRatio,
      walk_forward: walkForward,
    },
    robustness: {
      neighborhood: true,
      cost_perturb: [0.5, 1.5],
      delay_shift: 1,
      mc_runs: 0,
    },
  };
}

export function OptimizerPage({
  onOpenRun,
  onStudyCompleted,
}: OptimizerPageProps) {
  const parallelRef = useRef<HTMLDivElement>(null);
  const heatmapRef = useRef<HTMLDivElement>(null);
  const [oosRatio, setOosRatio] = useState("0.25");
  const [train, setTrain] = useState("12m");
  const [test, setTest] = useState("3m");
  const [step, setStep] = useState("3m");
  const [study, setStudy] = useState<StudyInfo | null>(null);
  const [trials, setTrials] = useState<TrialInfo[]>([]);
  const [surface, setSurface] = useState<ColumnarFrame | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stableRegionText = useMemo(
    () => (study ? JSON.stringify(study.stable_region.params) : ""),
    [study],
  );

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const ack = await api.submitOptimization(
        baseSpec(Number(oosRatio), { train, test, step }),
      );
      const [studyInfo, trialList, surfaceFrame] = await Promise.all([
        api.getOptimization(ack.study_id),
        api.getOptimizationTrials(ack.study_id),
        api.getOptimizationSurface(ack.study_id),
      ]);
      setStudy(studyInfo);
      setTrials(trialList.items);
      setSurface(surfaceFrame);
      onStudyCompleted?.(studyInfo, trialList.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交寻优失败");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!parallelRef.current || trials.length === 0) return;
    const chart = echarts.init(parallelRef.current, undefined, {
      renderer: "canvas",
    });
    chart.setOption({
      animation: false,
      parallelAxis: [
        { dim: 0, name: "trial" },
        { dim: 1, name: "objective" },
        { dim: 2, name: "robust" },
        { dim: 3, name: "flatness" },
      ],
      parallel: { left: 38, right: 18, top: 28, bottom: 20 },
      series: [
        {
          type: "parallel",
          lineStyle: { width: 1.4, opacity: 0.72 },
          data: trials.map((trial) => [
            trial.trial_no,
            trial.objective,
            trial.robust_score,
            trial.flatness_score,
          ]),
        },
      ],
    });
    return () => chart.dispose();
  }, [trials]);

  useEffect(() => {
    if (!heatmapRef.current || !surface) return;
    const chart = echarts.init(heatmapRef.current, undefined, {
      renderer: "canvas",
    });
    const robustIdx = surface.columns.indexOf("robust_score");
    const data = surface.rows.map((row, index) => [
      index % 2,
      Math.floor(index / 2),
      Number(row[robustIdx] ?? 0),
    ]);
    chart.setOption({
      animation: false,
      tooltip: { position: "top" },
      grid: { left: 34, right: 14, top: 12, bottom: 24 },
      xAxis: { type: "category", data: ["low", "high"] },
      yAxis: { type: "category", data: ["low", "high"] },
      visualMap: {
        min: 0.5,
        max: 1,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 0,
      },
      series: [{ type: "heatmap", data, label: { show: true } }],
    });
    return () => chart.dispose();
  }, [surface]);

  return (
    <div className={styles.page} data-testid="optimizer-page">
      <section className={styles.formPanel}>
        <div className={styles.header}>
          <h3>参数寻优</h3>
          <span>OP-01→04</span>
        </div>
        <div className={styles.grid3}>
          <label>
            OOS 比例
            <input
              data-testid="optimizer-oos-ratio"
              value={oosRatio}
              onChange={(event) => setOosRatio(event.target.value)}
            />
          </label>
          <label>
            训练窗
            <input
              data-testid="optimizer-walk-forward-train"
              value={train}
              onChange={(event) => setTrain(event.target.value)}
            />
          </label>
          <label>
            测试窗
            <input
              data-testid="optimizer-walk-forward-test"
              value={test}
              onChange={(event) => setTest(event.target.value)}
            />
          </label>
          <label>
            步长
            <input
              data-testid="optimizer-walk-forward-step"
              value={step}
              onChange={(event) => setStep(event.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          data-testid="submit-optimizer"
          onClick={submit}
          disabled={busy}
        >
          {busy ? "提交中" : "提交寻优"}
        </button>
        {error ? <ErrorState message={error} /> : null}
      </section>

      {study ? (
        <section
          className={styles.recommendation}
          data-testid="optimizer-recommendation-card"
        >
          <div className={styles.rating} data-testid="optimizer-rating">
            {study.rating}
          </div>
          <div>
            <h3>推荐参数</h3>
            <pre>{JSON.stringify(study.recommended_params, null, 2)}</pre>
            <p>{study.rating_reason}</p>
            <div
              className={styles.stableRegion}
              data-testid="optimizer-stable-region"
            >
              {stableRegionText}
            </div>
          </div>
        </section>
      ) : null}

      {study ? (
        <section className={styles.chartGrid}>
          <div className={styles.chartBlock}>
            <h3>平行坐标</h3>
            <div
              ref={parallelRef}
              className={styles.chart}
              data-testid="optimizer-parallel-coordinates"
            />
          </div>
          <div className={styles.chartBlock}>
            <h3>邻域热力图</h3>
            <div
              ref={heatmapRef}
              className={styles.chart}
              data-testid="optimizer-neighborhood-heatmap"
            />
          </div>
        </section>
      ) : null}

      {trials.length ? (
        <section className={styles.trials}>
          <h3>Trial 列表</h3>
          {trials.map((trial) => (
            <div
              key={trial.trial_no}
              className={styles.trialRow}
              data-testid="optimizer-trial-row"
            >
              <span>#{trial.trial_no}</span>
              <span>{trial.state}</span>
              <span>{trial.robust_score.toFixed(4)}</span>
              <button
                type="button"
                data-testid="optimizer-trial-run-link"
                onClick={() => onOpenRun(trial.child_run_id)}
              >
                {trial.child_run_id}
              </button>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
