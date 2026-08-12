import styles from "./Common.module.css";

export function ErrorState({
  message = "加载失败",
  traceId,
  onRetry,
}: {
  message?: string;
  traceId?: string;
  onRetry?: () => void;
}) {
  return (
    <div className={styles.stateBox}>
      <span className={styles.errorIcon}>!</span>
      <span className={styles.stateText} style={{ color: "#c2413b" }}>
        {message}
      </span>
      {traceId && (
        <span className={styles.traceId}>
          trace_id: {traceId}
        </span>
      )}
      {onRetry && (
        <button className={styles.retryBtn} onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  );
}
