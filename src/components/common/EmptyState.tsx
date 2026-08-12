import styles from "./Common.module.css";

export function EmptyState({ text = "暂无数据" }: { text?: string }) {
  return (
    <div className={styles.stateBox}>
      <span className={styles.emptyIcon}>—</span>
      <span className={styles.stateText}>{text}</span>
    </div>
  );
}
