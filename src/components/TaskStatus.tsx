import { useTaskPolling } from "../hooks/useTaskPolling";
import { LoadingState } from "./common/LoadingState";
import { EmptyState } from "./common/EmptyState";
import { ErrorState } from "./common/ErrorState";
import { StatusBadge } from "./common/StatusBadge";
import styles from "./TaskStatus.module.css";

interface TaskStatusProps {
  taskId: string | null;
}

const PHASES: Record<string, string> = {
  validating: "校验中",
  backtest_engine: "回测引擎执行中",
  computing_metrics: "指标计算中",
  complete: "完成",
};

function errorParts(error: unknown): { code?: number; message: string; traceId?: string } {
  if (typeof error === "string") return { message: error };
  if (!error || typeof error !== "object") return { message: "" };
  const value = error as { code?: number; message?: string; trace_id?: string };
  return {
    code: value.code,
    message: value.message ?? "",
    traceId: value.trace_id,
  };
}

export function TaskStatus({ taskId }: TaskStatusProps) {
  const { task, error, loading } = useTaskPolling(taskId);

  if (!taskId) {
    return (
      <div className={styles.panel} data-testid="task-status">
        <h3 className={styles.title}>任务状态</h3>
        <EmptyState text="提交回测以查看任务状态" />
      </div>
    );
  }

  return (
    <div className={styles.panel} data-testid="task-status">
      <h3 className={styles.title}>任务状态</h3>

      {loading && !task && <LoadingState text="查询任务状态…" />}

      {error && <ErrorState message={error} />}

      {task && (
        <div className={styles.taskCard}>
          <div className={styles.taskHeader}>
            <span className={styles.taskId} title={task.task_id}>
              {task.task_id.length > 30
                ? task.task_id.slice(0, 30) + "…"
                : task.task_id}
            </span>
            <StatusBadge status={task.status} />
          </div>

          {/* Progress bar */}
          {task.status !== "failed" && task.status !== "cancelled" && (
            <div className={styles.progressTrack}>
              <div
                className={`${styles.progressFill} ${
                  task.status === "succeeded" ? styles.progressDone : ""
                }`}
                style={{ width: `${task.progress_pct ?? 0}%` }}
              />
            </div>
          )}

          {/* Phase */}
          {task.phase && (
            <div className={styles.phase}>
              <span className={styles.phaseLabel}>阶段：</span>
              <span>{PHASES[task.phase] ?? task.phase}</span>
            </div>
          )}

          {/* Queued reason */}
          {task.status === "queued" && task.queued_reason && (
            <div className={styles.queuedReason}>
              排队原因：{task.queued_reason}
            </div>
          )}

          {/* Error display */}
          {task.error &&
            (() => {
              const err = errorParts(task.error);
              return (
                <div className={styles.taskError}>
                  <span>
                    {err.code !== undefined ? `[${err.code}] ` : ""}
                    {err.message}
                  </span>
                  {err.traceId && (
                    <span className={styles.taskTrace}>
                      trace_id: {err.traceId}
                    </span>
                  )}
                </div>
              );
            })()}
        </div>
      )}
    </div>
  );
}
