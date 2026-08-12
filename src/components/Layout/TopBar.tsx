import { useFicantLaunch } from "../../ficant/LaunchContext";
import styles from "./TopBar.module.css";

export function TopBar() {
  const { config, grant } = useFicantLaunch();

  return (
    <header className={styles.bar}>
      <input
        className={styles.search}
        aria-label="全局搜索"
        placeholder="搜索证券、策略或运行"
      />
      <div className={styles.spacer} />
      <div className={styles.runtime} title={config.apiBase}>
        <span className={styles.taskDot} />
        <span>Ficant 已授权</span>
        <span className={styles.scopeCount}>{grant?.scopes.length ?? 0}</span>
      </div>
    </header>
  );
}
