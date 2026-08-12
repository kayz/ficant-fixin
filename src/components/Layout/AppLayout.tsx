import type { ReactNode } from "react";
import { SideNav, type NavKey } from "./SideNav";
import { TopBar } from "./TopBar";
import styles from "./AppLayout.module.css";

interface AppLayoutProps {
  activeKey: NavKey;
  onNavigate: (key: NavKey) => void;
  children: ReactNode;
}

export function AppLayout({
  activeKey,
  onNavigate,
  children,
}: AppLayoutProps) {
  return (
    <div className={styles.shell}>
      <SideNav activeKey={activeKey} onNavigate={onNavigate} />
      <div className={styles.main}>
        <TopBar />
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
