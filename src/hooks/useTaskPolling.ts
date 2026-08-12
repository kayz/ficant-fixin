import { useCallback, useEffect, useRef, useState } from "react";
import type { TaskInfo } from "../contracts/api";
import { api } from "../api/client";

interface UseTaskPollingResult {
  task: TaskInfo | null;
  error: string | null;
  loading: boolean;
}

export function useTaskPolling(taskId: string | null): UseTaskPollingResult {
  const [task, setTask] = useState<TaskInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(async (id: string) => {
    try {
      const t = await api.getTask(id);
      setTask(t);
      setError(null);
      // Stop polling on terminal states
      if (
        t.status === "succeeded" ||
        t.status === "failed" ||
        t.status === "cancelled" ||
        t.status === "timeout"
      ) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "查询任务状态失败");
    }
  }, []);

  useEffect(() => {
    // Cleanup previous
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!taskId) {
      setTask(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setTask({
      task_id: taskId,
      kind: "backtest",
      status: "queued",
      progress_pct: 0,
      phase: "validating",
    });
    setError(null);

    // Immediate fetch
    poll(taskId);

    // Poll every 1.5s
    timerRef.current = setInterval(() => poll(taskId), 1500);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [taskId, poll]);

  // Set loading false once we have data
  useEffect(() => {
    if (task || error) setLoading(false);
  }, [task, error]);

  return { task, error, loading };
}
