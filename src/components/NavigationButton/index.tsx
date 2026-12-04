/**
 * 导航按钮组件（左上角收起入口）
 *
 * 功能：
 * - 默认贴合屏幕左上角，显示紧凑入口
 * - 鼠标悬停或键盘聚焦时展开
 * - 点击打开侧边导航菜单
 *
 * 使用位置：
 * - /views/Layout.tsx - 全局布局（左上角固定位置）
 */

import { Menu } from 'lucide-react';

interface NavigationButtonProps {
  onClick: () => void;
}

export function NavigationButton({ onClick }: NavigationButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group fixed left-0 top-0 z-40 flex h-7 w-7 items-center justify-center rounded-br-xl border-b border-r border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-muted)] transition-all duration-200 hover:h-10 hover:w-10 hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:h-10 focus-visible:w-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-primary)] active:scale-95 motion-reduce:transition-none"
      title="导航菜单"
      aria-label="打开导航菜单"
    >
      <Menu className="h-4 w-4 transition-all duration-200 group-hover:h-5 group-hover:w-5 group-focus-visible:h-5 group-focus-visible:w-5 motion-reduce:transition-none" />
    </button>
  );
}
