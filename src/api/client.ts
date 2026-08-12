/**
 * Transitional product API surface.
 *
 * The old Fixin HTTP backend was intentionally removed. These methods retain
 * the Classic UI's compile-time boundary while Ficant publishes the matching
 * versioned TypeScript contracts and business RPCs. No method returns mock data.
 */

import type {
  AiDraftEvent,
  AttributionGroupBy,
  AttributionWaterfall,
  ColumnarFrame,
  FactorList,
  FactorVersion,
  FactorVersionList,
  InstrumentList,
  RunComparison,
  RunInfo,
  RunList,
  RunSpecSubmit,
  SeriesFrame,
  SignalReplayResponse,
  StrategyList,
  StrategySaveResult,
  StrategyTemplateList,
  StudyInfo,
  StudySpecSubmit,
  StudySubmitAck,
  SubmitAck,
  TaskInfo,
  TaskList,
  TrialList,
} from "../contracts/api";

export class FicantCapabilityPendingError extends Error {
  constructor(capability: string) {
    super(`Ficant 尚未发布 Fixin Classic 所需能力：${capability}`);
    this.name = "FicantCapabilityPendingError";
  }
}

function pending<T>(capability: string): Promise<T> {
  return Promise.reject(new FicantCapabilityPendingError(capability));
}

export const api = {
  submitBacktest: (_spec: RunSpecSubmit): Promise<SubmitAck> => pending("回测提交"),
  getRun: (_runId: string): Promise<RunInfo> => pending("运行读取"),
  listBacktests: (_params?: { strategy_id?: string; limit?: number }): Promise<RunList> =>
    pending("运行列表"),
  getSeries: (_runId: string, _kind: string): Promise<SeriesFrame> =>
    pending("结果序列"),
  getAttribution: (
    _runId: string,
    _groupby: AttributionGroupBy,
  ): Promise<AttributionWaterfall> => pending("收益归因"),
  compareRuns: (_runIds: string[]): Promise<RunComparison> => pending("运行对比"),
  submitOptimization: (_spec: StudySpecSubmit): Promise<StudySubmitAck> =>
    pending("参数寻优"),
  getOptimization: (_studyId: string): Promise<StudyInfo> => pending("寻优结果"),
  getOptimizationTrials: (_studyId: string): Promise<TrialList> =>
    pending("寻优试验"),
  getOptimizationSurface: (_studyId: string): Promise<ColumnarFrame> =>
    pending("寻优参数面"),
  listSignals: (_params?: Record<string, unknown>): Promise<SignalReplayResponse> =>
    pending("实时信号"),
  signalWsUrl: (): string | null => null,
  getTask: (_taskId: string): Promise<TaskInfo> => pending("任务状态"),
  listTasks: (_params?: { kind?: string; status?: string }): Promise<TaskList> =>
    pending("任务列表"),
  listFactors: (_params?: { visibility?: string }): Promise<FactorList> =>
    pending("因子列表"),
  createFactor: (_payload: Record<string, unknown>): Promise<{ factor_id: string }> =>
    pending("因子创建"),
  listFactorVersions: (_factorId: string): Promise<FactorVersionList> =>
    pending("因子版本"),
  createFactorVersion: (
    _factorId: string,
    _payload: { code: string; meta_yaml: string; changelog?: string },
  ): Promise<FactorVersion> => pending("因子版本创建"),
  testFactorVersion: (
    _factorId: string,
    _version: number,
  ): Promise<{ task_id: string }> => pending("因子试算"),
  activateFactorVersion: (_factorId: string, _version: number): Promise<void> =>
    pending("因子激活"),
  updateFactorSubscription: (
    _factorId: string,
    _payload: { version: number; instrument_ids: string[] },
  ): Promise<void> => pending("因子订阅"),
  getFactorValues: (
    _factorId: string,
    _params: { version: number; instruments: string[] },
  ): Promise<ColumnarFrame> => pending("因子值"),
  listStrategies: (): Promise<StrategyList> => pending("策略列表"),
  listStrategyTemplates: (): Promise<StrategyTemplateList> => pending("策略模板"),
  createAiDraft: (_payload: Record<string, unknown>): Promise<AiDraftEvent[]> =>
    pending("AI 策略草案"),
  saveStrategy: (_payload: Record<string, unknown>): Promise<StrategySaveResult> =>
    pending("策略保存"),
  listInstruments: (_params?: Record<string, unknown>): Promise<InstrumentList> =>
    pending("证券查询"),
  getDataset: (
    _instrumentId: string,
    _dataset: string,
    _params?: Record<string, unknown>,
  ): Promise<ColumnarFrame> => pending("数据集读取"),
};
