export type JsonScalar = string | number | boolean | null;
export type JsonObject = Record<string, unknown>;

export type ErrorResponse = {
  code: number;
  message: string;
  trace_id: string;
};

export type InstrumentBrief = {
  instrument_id: string;
  name: string;
  asset_class: "BOND" | "FUTURE" | "EQUITY" | "ETF";
  market: "IB" | "SSE" | "SZSE" | "CFFEX";
  short_name?: string;
  remaining_maturity_label?: string;
  search_aliases?: string[];
};

export type InstrumentList = {
  items: InstrumentBrief[];
  next_cursor?: string | null;
};

export type ColumnarFrame = {
  columns: string[];
  rows: JsonScalar[][];
  truncated: boolean;
};

export type SeriesFrame = ColumnarFrame & {
  runs?: string[];
  downsampled?: boolean;
};

export type TaskStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "timeout";

export type SubmitAck = {
  task_id: string;
  cache_hit: boolean;
  cached_run_id?: string;
};

export type Metric = { key: string; value: number };
export type CheckReportStatus = "ok" | "warning" | "error";
export type CheckReportBlock = {
  key: string;
  title: string;
  status: CheckReportStatus;
  summary: string;
  detail?: string;
};
export type CheckReport = { blocks: CheckReportBlock[] };

export type RunSpecSubmit = {
  strategy: { strategy_id: string; version: number; params?: JsonObject };
  universe: string[] | { rules: string[] };
  range: { start: string; end: string };
  clock: { master_calendar: string; freq: string };
  execution?: JsonObject;
  accounts?: JsonObject;
  mode?: "event" | "vector_quick";
  seed?: number;
  artifacts?: JsonObject;
};

export type RunInfo = {
  run_id: string;
  strategy_id: string;
  strategy_version: number;
  params?: JsonObject;
  status: TaskStatus;
  metrics: Metric[];
  fingerprint: {
    strategy_ref: string;
    data_ref: string;
    env_ref: string;
    engine_ref: string;
  };
  reproducible: boolean;
  divergent?: boolean;
  created_at?: string;
  created_by?: string;
  tags?: string[];
  starred?: boolean;
  check_report?: CheckReport;
};

export type RunList = { items: RunInfo[]; next_cursor?: string | null };
export type AttributionGroupBy = "total" | "month" | "instrument";
export type AttributionWaterfallItem = {
  group: string;
  key: string;
  value: number;
  status?: string;
};
export type AttributionWaterfall = {
  groupby: string;
  residual_warn: boolean;
  items: AttributionWaterfallItem[];
};
export type MetricTable = { columns: string[]; rows: JsonScalar[][] };
export type RunComparison = {
  run_ids: string[];
  metrics: MetricTable;
  nav: SeriesFrame;
};

export type StudyRating = "A" | "B" | "C" | "D";
export type StableRegion = {
  params: JsonObject;
  support: number;
  flatness_score: number;
};
export type StudyInfo = {
  study_id: string;
  status: TaskStatus;
  progress: { done: number; pruned: number; failed: number; total: number };
  best_params?: JsonObject;
  recommended_params: JsonObject;
  stable_region: StableRegion;
  rating: StudyRating;
  rating_reason: string;
  is_metrics: Metric[];
  oos_metrics: Metric[];
  oos_decay: number;
  robust_score: number;
  child_run_ids: string[];
  attribution_summary?: string;
};
export type TrialInfo = {
  trial_no: number;
  state: string;
  params: JsonObject;
  objective: number;
  robust_score: number;
  is_metrics: Metric[];
  oos_metrics: Metric[];
  child_run_id: string;
  child_task_id?: string;
  flatness_score: number;
  cost_sensitivity: number;
  latency_sensitivity: number;
};
export type TrialList = { items: TrialInfo[] };
export type StudySpecSubmit = {
  base_runspec: RunSpecSubmit;
  space: JsonObject;
  algo: string;
  max_trials: number;
  objective: string;
  validation: {
    oos_ratio: number;
    walk_forward: { train: string; test: string; step: string };
  };
  robustness?: JsonObject;
};
export type StudySubmitAck = SubmitAck & { study_id: string };

export type TaskRelated = { run_id?: string; study_id?: string; factor_id?: string };
export type TaskInfo = {
  task_id: string;
  kind: string;
  status: TaskStatus;
  priority?: "interactive" | "normal" | "low";
  progress_pct?: number;
  phase?: string;
  queued_reason?: string;
  run_id?: string;
  related?: TaskRelated;
  error?: ErrorResponse;
  submitted_at?: string;
  finished_at?: string;
};
export type TaskList = { items: TaskInfo[]; next_cursor?: string | null };

export type FactorSubscription = {
  factor_id: string;
  version: number;
  instrument_ids: string[];
};
export type FactorSummary = {
  factor_id: string;
  name: string;
  description?: string;
  visibility: "private" | "tenant" | "builtin";
  active_version?: number | null;
  subscription?: FactorSubscription | null;
};
export type FactorList = { items: FactorSummary[]; next_cursor?: string | null };
export type FactorVersion = {
  version: number;
  status: string;
  code?: string;
  meta_yaml?: string;
  changelog?: string;
  test_task_id?: string | null;
};
export type FactorVersionList = { items: FactorVersion[]; next_cursor?: string | null };

export type AiDraftEvent = { event: string; data: JsonObject };
export type StrategySaveResult = { strategy_id: string; version: number };
export type StrategyVersion = {
  version: number;
  code?: string;
  params_schema?: JsonObject;
  changelog?: string | null;
  origin?: string;
};
export type StrategySummary = {
  strategy_id: string;
  name: string;
  origin: string;
  versions: StrategyVersion[];
};
export type StrategyList = { items: StrategySummary[]; next_cursor?: string | null };
export type StrategyTemplate = {
  template_id: string;
  name: string;
  description?: string;
  params_schema?: JsonObject;
};
export type StrategyTemplateList = { templates: StrategyTemplate[] };

export type SignalLatency = {
  source_to_gateway_ms: number;
  gateway_to_ws_ms?: number | null;
  replay_lag_ms?: number | null;
};
export type SignalEvent = {
  event_id: string;
  sequence: number;
  tenant_id: string;
  factor_id: string;
  channel: string;
  instrument_id: string;
  severity: string;
  event_ts_ms: number;
  source_event_ts_ms?: number | null;
  gateway_publish_ts_ms: number;
  latency: SignalLatency;
  value?: number | null;
  score?: number | null;
  signal?: number | null;
  payload?: JsonObject;
};
export type SignalReplayResponse = {
  items: SignalEvent[];
  next_last_event_id?: string | null;
  replayed_count: number;
  server_ts_ms: number;
};
export type SignalServerMessage =
  | { type: "signal"; event: SignalEvent; replay: boolean; gateway_send_ts_ms: number }
  | { type: "subscribed"; channel: string; replayed: number; last_event_id?: string | null }
  | { type: "unsubscribed"; channel: string }
  | { type: "pong"; server_ts_ms: number; client_ts_ms?: number | null }
  | { type: "heartbeat"; server_ts_ms: number }
  | { type: "error"; code: string; message: string };
