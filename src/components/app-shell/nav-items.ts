export interface NavItem {
  label: string;
  href: string;
  icon: "dashboard" | "transactions" | "budgets" | "reports" | "insights";
}

export const APP_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: "dashboard",
  },
  {
    label: "Transactions",
    href: "/transactions",
    icon: "transactions",
  },
  {
    label: "Budgets",
    href: "/budgets",
    icon: "budgets",
  },
  {
    label: "Reports",
    href: "/reports",
    icon: "reports",
  },
  {
    label: "AI Insights",
    href: "/insights",
    icon: "insights",
  },
];
