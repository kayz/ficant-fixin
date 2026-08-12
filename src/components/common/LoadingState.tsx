import styles from "./Common.module.css";

export function LoadingState({ text = "加载中…" }: { text?: string }) {
  return (
    <div className={styles.stateBox}>
      <div className={styles.spinner} />
      <span className={styles.stateText}>{text}</span>
    </div>
  );
}
