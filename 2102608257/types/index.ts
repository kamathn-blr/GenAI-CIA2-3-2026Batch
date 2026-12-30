/**
 * Shared domain types will be added incrementally as each phase is implemented.
 */
export type NavItem = {
  label: string;
  href: string;
  iconName:
    | "layout-dashboard"
    | "receipt"
    | "bar-chart-3"
    | "alert-triangle"
    | "bot"
    | "trending-up"
    | "sliders-horizontal"
    | "file-text"
    | "settings";
};
