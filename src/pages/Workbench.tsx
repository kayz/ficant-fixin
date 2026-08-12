import { useCallback, useEffect, useRef, useState } from "react";
import { BacktestForm, type StrategyRef } from "../components/BacktestForm";
import { TaskStatus } from "../components/TaskStatus";
import { NavChart } from "../components/NavChart";
import { RecentRuns } from "../components/RecentRuns";
import { DataCatalog } from "../components/DataCatalog";
import { FactorEditor } from "../components/FactorEditor";
import { StrategyIde } from "../components/StrategyIde";
import { OptimizerPage } from "../components/OptimizerPage";
import { SignalWall } from "../components/SignalWall";
import { useTaskPolling } from "../hooks/useTaskPolling";
import { api } from "../api/client";
import type {
  FactorSummary,
  RunInfo,
  StrategySummary,
  StudyInfo,
  SubmitAck,
  TrialInfo,
} from "../contracts/api";
import type { NavKey } from "../components/Layout/SideNav";
import styles from "./Workbench.module.css";

const VIEW_TITLES: Record<NavKey, string> = {
  workbench: "工作台",
  data: "数据",
  factors: "因子",
  strategies: "策略",
  backtest: "回测",
  optimize: "寻优",
  signals: "信号",
  tasks: "任务",
};

interface WorkbenchProps {
  activeView: NavKey;
  onNavigate: (key: NavKey) => void;
}

type PendingEntryMode =
  | { view: "factors"; mode: "editor" }
  | { view: "strategies"; mode: "ide" }
  | { view: "backtest"; mode: "form" | "detail" }
  | { view: "optimize"; mode: "form" | "detail" };

function latestStrategyVersion(strategy: StrategySummary): number | null {
  const version = [...strategy.versions].sort((a, b) => b.version - a.version)[0];
  return version?.version ?? null;
}

function metricValue(run: RunInfo, key: string): number | null {
  return run.metrics.find((metric) => metric.key === key)?.value ?? null;
}

function formatPercent(value: number | null): string {
  if (value === null) return "--";
  return `${(value * 100).toFixed(2)}%`;
}

export function Workbench({ activeView, onNavigate }: WorkbenchProps) {
  const pendingEntryModeRef = useRef<PendingEntryMode | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [lastAck, setLastAck] = useState<SubmitAck | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [initialStrategyRef, setInitialStrategyRef] =
    useState<StrategyRef | null>(null);
  const [historyStrategyId, setHistoryStrategyId] = useState("ta_single");
  const [recentRuns, setRecentRuns] = useState<RunInfo[]>([]);
  const [allRuns, setAllRuns] = useState<RunInfo[]>([]);
  const [factorItems, setFactorItems] = useState<FactorSummary[]>([]);
  const [strategyItems, setStrategyItems] = useState<StrategySummary[]>([]);
  const [studies, setStudies] = useState<StudyInfo[]>([]);
  const [studyTrials, setStudyTrials] = useState<Record<string, TrialInfo[]>>({});
  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(null);
  const [factorMode, setFactorMode] = useState<"list" | "editor">("list");
  const [strategyMode, setStrategyMode] = useState<"list" | "ide">("list");
  const [backtestMode, setBacktestMode] = useState<"list" | "form" | "detail">(
    "list",
  );
  const [optimizeMode, setOptimizeMode] = useState<"list" | "form" | "detail">(
    "list",
  );
  const { task } = useTaskPolling(taskId);

  const refreshRecentRuns = useCallback(async () => {
    try {
      const list = await api.listBacktests({
        strategy_id: historyStrategyId,
        limit: 10,
      });
      setRecentRuns(list.items);
    } catch {
      setRecentRuns([]);
    }
  }, [historyStrategyId]);

  const refreshAllRuns = useCallback(async () => {
    try {
      const list = await api.listBacktests({ limit: 20 });
      setAllRuns(list.items);
    } catch {
      setAllRuns([]);
    }
  }, []);

  const refreshFactors = useCallback(async () => {
    try {
      const list = await api.listFactors({ visibility: "mine" });
      setFactorItems(list.items ?? []);
    } catch {
      setFactorItems([]);
    }
  }, []);

  const refreshStrategies = useCallback(async () => {
    try {
      const list = await api.listStrategies();
      setStrategyItems(list.items ?? []);
    } catch {
      setStrategyItems([]);
    }
  }, []);

  const handleSubmitted = useCallback(
    (ack: SubmitAck) => {
      setLastAck(ack);
      setTaskId(ack.task_id);
      setSelectedRunId(null);
      void refreshAllRuns();
    },
    [refreshAllRuns],
  );

  useEffect(() => {
    void refreshRecentRuns();
  }, [refreshRecentRuns]);

  useEffect(() => {
    void refreshAllRuns();
    void refreshFactors();
    void refreshStrategies();
  }, [refreshAllRuns, refreshFactors, refreshStrategies]);

  useEffect(() => {
    if (task?.status === "succeeded") {
      void refreshRecentRuns();
      void refreshAllRuns();
    }
  }, [
    task?.status,
    task?.related?.run_id,
    task?.run_id,
    refreshRecentRuns,
    refreshAllRuns,
  ]);

  useEffect(() => {
    if (!taskId) return;
    const timers = [4500, 7000].map((delay) =>
      window.setTimeout(() => {
        void refreshRecentRuns();
        void refreshAllRuns();
      }, delay),
    );
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [taskId, refreshRecentRuns, refreshAllRuns]);

  useEffect(() => {
    const pending = pendingEntryModeRef.current;
    if (pending?.view === activeView) {
      pendingEntryModeRef.current = null;
      if (pending.view === "factors") setFactorMode(pending.mode);
      if (pending.view === "strategies") setStrategyMode(pending.mode);
      if (pending.view === "backtest") setBacktestMode(pending.mode);
      if (pending.view === "optimize") setOptimizeMode(pending.mode);
      return;
    }

    if (activeView === "factors") setFactorMode("list");
    if (activeView === "strategies") setStrategyMode("list");
    if (activeView === "backtest") setBacktestMode("list");
    if (activeView === "optimize") setOptimizeMode("list");
  }, [activeView]);

  const cacheHitBanner = lastAck?.cache_hit ? (
    <div className={styles.cacheHit} data-testid="cache-hit-banner">
      命中缓存，未重算。run_id: {lastAck.cached_run_id ?? "已复用"}
    </div>
  ) : null;

  const backtestColumn = (
    <div className={styles.leftCol}>
      <BacktestForm
        onSubmitted={handleSubmitted}
        initialStrategyRef={initialStrategyRef}
        onStrategySelected={setHistoryStrategyId}
      />
      {cacheHitBanner}
      <TaskStatus taskId={taskId} />
    </div>
  );

  const resultColumn = (
    <div className={styles.rightCol}>
      <NavChart task={task} runId={selectedRunId} />
      <RecentRuns
        runs={recentRuns}
        onSelectRun={setSelectedRunId}
        selectedRunId={selectedRunId}
      />
    </div>
  );

  const openOptimizerRun = useCallback(
    (runId: string) => {
      setSelectedRunId(runId);
      setBacktestMode("detail");
      pendingEntryModeRef.current = { view: "backtest", mode: "detail" };
      onNavigate("backtest");
    },
    [onNavigate],
  );

  const handleBacktestSavedStrategy = useCallback(
    (strategy: StrategyRef) => {
      setInitialStrategyRef(strategy);
      setHistoryStrategyId(strategy.strategy_id);
      setSelectedRunId(null);
      setBacktestMode("form");
      pendingEntryModeRef.current = { view: "backtest", mode: "form" };
      onNavigate("backtest");
    },
    [onNavigate],
  );

  const handleOptimizationCompleted = useCallback(
    (study: StudyInfo, trials: TrialInfo[]) => {
      setStudies((prev) => [
        study,
        ...prev.filter((item) => item.study_id !== study.study_id),
      ]);
      setStudyTrials((prev) => ({ ...prev, [study.study_id]: trials }));
      setSelectedStudyId(study.study_id);
    },
    [],
  );

  const openBacktestForm = useCallback(() => {
    setBacktestMode("form");
    pendingEntryModeRef.current = { view: "backtest", mode: "form" };
    onNavigate("backtest");
  }, [onNavigate]);

  const openStrategyIde = useCallback(() => {
    setStrategyMode("ide");
    pendingEntryModeRef.current = { view: "strategies", mode: "ide" };
    onNavigate("strategies");
  }, [onNavigate]);

  const renderFactorList = () => (
    <section className={styles.resourcePanel} data-testid="factor-list-page">
      <div className={styles.resourceHeader}>
        <div>
          <h2>因子库</h2>
          <p>先查看已有因子、激活版本和订阅状态，再进入编辑或试算。</p>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="new-factor-button"
          onClick={() => setFactorMode("editor")}
        >
          新建因子
        </button>
      </div>
      <div className={styles.resourceSummary}>
        <span>共 {factorItems.length} 个因子</span>
        <span>已激活 {factorItems.filter((item) => item.active_version).length} 个</span>
      </div>
      {factorItems.length === 0 ? (
        <div className={styles.emptyList}>暂无因子，先新建一个 on_batch 因子。</div>
      ) : (
        <div className={styles.resourceList}>
          {factorItems.map((factor) => (
            <button
              key={factor.factor_id}
              type="button"
              className={styles.resourceRow}
              data-testid="factor-list-row"
              onClick={() => setFactorMode("editor")}
            >
              <span className={styles.rowTitle}>{factor.name}</span>
              <span className={styles.rowMeta}>{factor.factor_id}</span>
              <span className={styles.rowMeta}>
                {factor.subscription?.instrument_ids.length
                  ? `${factor.subscription.instrument_ids.length} 标的`
                  : "未订阅"}
              </span>
              <span className={styles.rowStatus}>
                {factor.active_version ? `已激活 v${factor.active_version}` : "未激活"}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  const renderStrategyList = () => (
    <section className={styles.resourcePanel} data-testid="strategy-list-page">
      <div className={styles.resourceHeader}>
        <div>
          <h2>策略库</h2>
          <p>查看已保存策略和版本，再进入 IDE 生成、保存或继续调试。</p>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="new-strategy-button"
          onClick={() => setStrategyMode("ide")}
        >
          AI 生成策略
        </button>
      </div>
      <div className={styles.resourceSummary}>
        <span>共 {strategyItems.length} 个策略</span>
        <span>AI 来源 {strategyItems.filter((item) => item.origin === "ai").length} 个</span>
      </div>
      {strategyItems.length === 0 ? (
        <div className={styles.emptyList}>暂无保存策略，可以从 AI 草稿开始。</div>
      ) : (
        <div className={styles.resourceList}>
          {strategyItems.map((strategy) => (
            <button
              key={strategy.strategy_id}
              type="button"
              className={styles.resourceRow}
              data-testid="strategy-list-row"
              onClick={() => setStrategyMode("ide")}
            >
              <span className={styles.rowTitle}>{strategy.name}</span>
              <span className={styles.rowMeta}>{strategy.strategy_id}</span>
              <span className={styles.rowMeta}>{strategy.origin}</span>
              <span className={styles.rowStatus}>
                {latestStrategyVersion(strategy)
                  ? `最新 v${latestStrategyVersion(strategy)}`
                  : "无版本"}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  const renderBacktestList = () => (
    <section className={styles.resourcePanel} data-testid="backtest-list-page">
      <div className={styles.resourceHeader}>
        <div>
          <h2>回测记录</h2>
          <p>先查看已提交 run、状态和关键指标，再进入报告或新建回测。</p>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="new-backtest-button"
          onClick={() => setBacktestMode("form")}
        >
          新建回测
        </button>
      </div>
      <div className={styles.resourceSummary}>
        <span>共 {allRuns.length} 个 run</span>
        <span>可点击任一 run 查看报告并比较</span>
      </div>
      {allRuns.length === 0 ? (
        <div className={styles.emptyList}>暂无回测记录，可以从已保存策略发起。</div>
      ) : (
        <div className={styles.resourceList}>
          {allRuns.map((run) => (
            <button
              key={run.run_id}
              type="button"
              className={styles.resourceRow}
              data-testid="backtest-list-row"
              onClick={() => {
                setSelectedRunId(run.run_id);
                setBacktestMode("detail");
              }}
            >
              <span className={styles.rowTitle}>
                {run.strategy_id}@{run.strategy_version}
              </span>
              <span className={styles.rowMeta}>{run.run_id.slice(0, 12)}...</span>
              <span className={styles.rowMeta}>
                年化 {formatPercent(metricValue(run, "annual_return"))}
              </span>
              <span className={styles.rowStatus}>{run.status}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  const selectedStudy = studies.find((study) => study.study_id === selectedStudyId);

  const renderOptimizerList = () => (
    <section className={styles.resourcePanel} data-testid="optimizer-list-page">
      <div className={styles.resourceHeader}>
        <div>
          <h2>寻优任务</h2>
          <p>先查看已完成 study、评级和稳定区域，再进入新建寻优。</p>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="new-optimizer-button"
          onClick={() => setOptimizeMode("form")}
        >
          新建寻优
        </button>
      </div>
      <div className={styles.resourceSummary}>
        <span>当前会话 {studies.length} 个 study</span>
        <span>强制 OOS + walk-forward</span>
      </div>
      {studies.length === 0 ? (
        <div className={styles.emptyList}>暂无寻优任务，提交一次后会在这里保留状态。</div>
      ) : (
        <div className={styles.resourceList}>
          {studies.map((study) => (
            <button
              key={study.study_id}
              type="button"
              className={styles.resourceRow}
              data-testid="optimizer-list-row"
              onClick={() => {
                setSelectedStudyId(study.study_id);
                setOptimizeMode("detail");
              }}
            >
              <span className={styles.rowTitle}>{study.study_id}</span>
              <span className={styles.rowMeta}>评级 {study.rating}</span>
              <span className={styles.rowMeta}>
                {study.progress.done}/{study.progress.total} trials
              </span>
              <span className={styles.rowStatus}>{study.status}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  const renderBacktestDetail = () => (
    <div className={styles.mainGrid} data-testid="workbench-view-backtest">
      <div className={styles.leftCol}>
        <section className={styles.detailPanel} data-testid="backtest-detail-page">
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setBacktestMode("list")}
          >
            返回回测列表
          </button>
          <h2>回测报告</h2>
          <p>{selectedRunId ?? "请选择一个 run 查看报告。"}</p>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setBacktestMode("form")}
          >
            新建回测
          </button>
        </section>
      </div>
      {resultColumn}
    </div>
  );

  const renderOptimizerDetail = () => {
    const trials = selectedStudy ? studyTrials[selectedStudy.study_id] ?? [] : [];
    return (
      <section className={styles.resourcePanel} data-testid="optimizer-detail-page">
        <div className={styles.resourceHeader}>
          <div>
            <h2>{selectedStudy?.study_id ?? "寻优详情"}</h2>
            <p>
              {selectedStudy
                ? `评级 ${selectedStudy.rating}，${selectedStudy.rating_reason}`
                : "请选择一个寻优任务。"}
            </p>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setOptimizeMode("list")}
          >
            返回寻优列表
          </button>
        </div>
        {selectedStudy ? (
          <>
            <div className={styles.resourceSummary}>
              <span>robust {selectedStudy.robust_score.toFixed(3)}</span>
              <span>OOS decay {selectedStudy.oos_decay.toFixed(3)}</span>
              <span>稳定区域 {JSON.stringify(selectedStudy.stable_region.params)}</span>
            </div>
            <div className={styles.resourceList}>
              {trials.map((trial) => (
                <button
                  key={trial.trial_no}
                  type="button"
                  className={styles.resourceRow}
                  data-testid="optimizer-detail-trial-row"
                  onClick={() => openOptimizerRun(trial.child_run_id)}
                >
                  <span className={styles.rowTitle}>Trial #{trial.trial_no}</span>
                  <span className={styles.rowMeta}>{trial.state}</span>
                  <span className={styles.rowMeta}>
                    robust {trial.robust_score.toFixed(3)}
                  </span>
                  <span className={styles.rowStatus}>{trial.child_run_id}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </section>
    );
  };

  const renderActiveView = () => {
    switch (activeView) {
      case "workbench":
        return (
          <div
            className={styles.mainGrid}
            data-testid="workbench-view-workbench"
          >
            {backtestColumn}
            <div className={styles.rightCol}>
              <DataCatalog />
              <NavChart task={task} runId={selectedRunId} />
              <RecentRuns
                runs={recentRuns}
                onSelectRun={setSelectedRunId}
                selectedRunId={selectedRunId}
              />
            </div>
          </div>
        );
      case "data":
        return (
          <div className={styles.singleView} data-testid="workbench-view-data">
            <DataCatalog />
          </div>
        );
      case "factors":
        return (
          <div
            className={styles.singleView}
            data-testid="workbench-view-factors"
          >
            {factorMode === "list" ? (
              renderFactorList()
            ) : (
              <>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    void refreshFactors();
                    setFactorMode("list");
                  }}
                >
                  返回因子列表
                </button>
                <FactorEditor onChanged={refreshFactors} />
              </>
            )}
          </div>
        );
      case "strategies":
        return (
          <div
            className={styles.singleView}
            data-testid="workbench-view-strategies"
          >
            {strategyMode === "list" ? (
              renderStrategyList()
            ) : (
              <>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    void refreshStrategies();
                    setStrategyMode("list");
                  }}
                >
                  返回策略列表
                </button>
                <StrategyIde
                  onBacktestSavedStrategy={handleBacktestSavedStrategy}
                  onSaved={refreshStrategies}
                />
              </>
            )}
          </div>
        );
      case "backtest":
        if (backtestMode === "list") {
          return (
            <div
              className={styles.singleView}
              data-testid={`workbench-view-${activeView}`}
            >
              {renderBacktestList()}
            </div>
          );
        }
        if (backtestMode === "detail") {
          return renderBacktestDetail();
        }
        return (
          <div
            className={styles.mainGrid}
            data-testid={`workbench-view-${activeView}`}
          >
            <div className={styles.leftCol}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  void refreshAllRuns();
                  setBacktestMode("list");
                }}
              >
                返回回测列表
              </button>
              {backtestColumn}
            </div>
            {resultColumn}
          </div>
        );
      case "tasks":
        return (
          <div className={styles.mainGrid} data-testid="workbench-view-tasks">
            <div className={styles.leftCol}>
              <TaskStatus taskId={taskId} />
            </div>
            <div className={styles.rightCol}>
              <RecentRuns
                runs={recentRuns}
                onSelectRun={setSelectedRunId}
                selectedRunId={selectedRunId}
              />
            </div>
          </div>
        );
      case "optimize":
        return (
          <div
            className={styles.singleView}
            data-testid={`workbench-view-${activeView}`}
          >
            {optimizeMode === "list" ? renderOptimizerList() : null}
            {optimizeMode === "detail" ? renderOptimizerDetail() : null}
            {optimizeMode === "form" ? (
              <>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setOptimizeMode("list")}
                >
                  返回寻优列表
                </button>
                <OptimizerPage
                  onOpenRun={openOptimizerRun}
                  onStudyCompleted={handleOptimizationCompleted}
                />
              </>
            ) : null}
          </div>
        );
      case "signals":
        return (
          <div
            className={styles.singleView}
            data-testid={`workbench-view-${activeView}`}
          >
            <SignalWall />
          </div>
        );
    }
  };

  return (
    <div className={styles.workbench} data-testid="workbench">
      {/* Quick actions */}
      <div className={styles.actions}>
        <div className={styles.pageTitle} data-testid="page-title">
          {VIEW_TITLES[activeView]}
        </div>
        <div className={styles.actionBtns}>
          <button
            className={styles.primaryBtn}
            onClick={openBacktestForm}
          >
            新建回测
          </button>
          <button
            className={styles.secondaryBtn}
            onClick={openStrategyIde}
          >
            从模板开始
          </button>
          <button
            className={styles.secondaryBtn}
            onClick={openStrategyIde}
          >
            AI 生成策略
          </button>
        </div>
      </div>

      {renderActiveView()}
    </div>
  );
}
