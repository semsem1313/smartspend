export interface NavItem {
  label: string;
  mobileLabel: string;
  href: string;
  icon:
    | "dashboard"
    | "transactions"
    | "wallets"
    | "budgets"
    | "reports"
    | "insights";
}

export const APP_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    mobileLabel: "Home",
    href: "/dashboard",
    icon: "dashboard",
  },
  {
    label: "Transactions",
    mobileLabel: "Txns",
    href: "/transactions",
    icon: "transactions",
  },
  {
    label: "Bank & Wallet",
    mobileLabel: "Bank",
    href: "/bank-wallet",
    icon: "wallets",
  },
  {
    label: "Budgets",
    mobileLabel: "Budgets",
    href: "/budgets",
    icon: "budgets",
  },
  {
    label: "Reports",
    mobileLabel: "Reports",
    href: "/reports",
    icon: "reports",
  },
  {
    label: "AI Insights",
    mobileLabel: "Insights",
    href: "/insights",
    icon: "insights",
  },
];
