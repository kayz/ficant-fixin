import type { TaskStatus } from "../../contracts/api";
import styles from "./Common.module.css";

const STATUS_META: Record<
  TaskStatus,
  { label: string; className: string }
> = {
  queued: { label: "排队中", className: "badgeQueued" },
  running: { label: "运行中", className: "badgeRunning" },
  succeeded: { label: "已完成", className: "badgeSucceeded" },
  failed: { label: "失败", className: "badgeFailed" },
  cancelled: { label: "已取消", className: "badgeCancelled" },
  timeout: { label: "超时", className: "badgeTimeout" },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    className: "badgeQueued",
  };
  return (
    <span className={`${styles.badge} ${styles[meta.className]}`}>
      {meta.label}
    </span>
  );
}
