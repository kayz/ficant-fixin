import { useFicantLaunch } from "../../ficant/LaunchContext";
import styles from "./SideNav.module.css";

interface NavItem {
  key: NavKey;
  label: string;
}

export type NavKey =
  | "workbench"
  | "data"
  | "factors"
  | "strategies"
  | "backtest"
  | "optimize"
  | "signals"
  | "tasks";

const NAV_ITEMS: NavItem[] = [
  { key: "workbench", label: "工作台" },
  { key: "data", label: "数据" },
  { key: "factors", label: "因子" },
  { key: "strategies", label: "策略" },
  { key: "backtest", label: "回测" },
  { key: "optimize", label: "寻优" },
  { key: "signals", label: "信号" },
  { key: "tasks", label: "任务" },
];

interface SideNavProps {
  activeKey: NavKey;
  onNavigate: (key: NavKey) => void;
}

export function SideNav({ activeKey, onNavigate }: SideNavProps) {
  const { grant } = useFicantLaunch();

  return (
    <nav className={styles.nav}>
      <div className={styles.brand}>
        <span className={styles.logo}>F</span>
        <span className={styles.brandName}>FIXIN</span>
      </div>

      <div className={styles.items}>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            className={`${styles.item} ${
              activeKey === item.key ? styles.itemActive : ""
            }`}
            type="button"
            onClick={() => onNavigate(item.key)}
            aria-current={activeKey === item.key ? "page" : undefined}
            data-testid={`nav-item-${item.key}`}
          >
            {activeKey === item.key && <span className={styles.activeDot} />}
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.footer}>
        <div className={styles.tenant}>Ficant WebApp</div>
        <div className={styles.role}>{grant?.scopes.length ?? 0} 项授权能力</div>
      </div>
    </nav>
  );
}
