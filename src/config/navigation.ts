import {
  LayoutDashboard,
  Wallet,
  Files,
  Calculator,
  ClipboardList,
  CalendarDays,
  Settings,
  Users,
  Landmark,
  Bot,
  ArrowDownLeft,
  ArrowUpRight,
  List,
  Receipt,
  Contact,
  BookOpen,
  ListTodo,
  LifeBuoy,
  Bell,
  Building2,
  UserRound,
  Shield,
  SlidersHorizontal,
  Palette,
} from 'lucide-react';

export const navigationGroups = [
  { key: 'workspace', items: [{ key: 'dashboard', href: '/dashboard', icon: LayoutDashboard }] },
  {
    key: 'finance',
    items: [
      { key: 'financeOverview', href: '/finance', icon: Wallet },
      { key: 'income', href: '/income', icon: ArrowDownLeft },
      { key: 'expenses', href: '/expenses', icon: ArrowUpRight },
      { key: 'transactions', href: '/transactions', icon: List },
      { key: 'invoices', href: '/invoices', icon: Receipt },
      { key: 'banking', href: '/banking', icon: Landmark },
      { key: 'counterparties', href: '/counterparties', icon: Contact },
      { key: 'financialCategories', href: '/financial-categories', icon: ClipboardList },
    ],
  },
  {
    key: 'accounting',
    items: [
      { key: 'documents', href: '/documents', icon: Files },
      { key: 'regulatoryLibrary', href: '/regulatory-library', icon: BookOpen },
      { key: 'ledger', href: '/accounting', icon: BookOpen },
      { key: 'taxes', href: '/taxes', icon: Calculator },
      { key: 'reports', href: '/reports', icon: ClipboardList },
      { key: 'calendar', href: '/calendar', icon: CalendarDays },
    ],
  },
  {
    key: 'management',
    items: [
      { key: 'employees', href: '/users', icon: Users },
      { key: 'roles', href: '/roles', icon: Shield },
      { key: 'auditLog', href: '/audit-log', icon: List },
      { key: 'platformAdmin', href: '/platform-admin', icon: SlidersHorizontal },
      { key: 'tasks', href: '/tasks', icon: ListTodo },
    ],
  },
  {
    key: 'tools',
    items: [
      { key: 'assistant', href: '/assistant', icon: Bot },
      { key: 'support', href: '/support', icon: LifeBuoy },
    ],
  },
  { key: 'system', items: [{ key: 'settings', href: '/settings', icon: Settings }] },
] as const;

export const utilityNavigation = [
  { key: 'companies', href: '/companies', icon: Building2 },
  { key: 'notifications', href: '/notifications', icon: Bell },
  { key: 'profile', href: '/profile', icon: UserRound },
  { key: 'account', href: '/profile/account', icon: SlidersHorizontal },
  { key: 'security', href: '/profile/security', icon: Shield },
  { key: 'designSystem', href: '/design-system', icon: Palette },
] as const;

export const navigation = [
  ...navigationGroups.flatMap(({ items }) => [...items]),
  ...utilityNavigation,
];
export type NavigationItem = (typeof navigation)[number];
export type ModuleKey = NavigationItem['key'];
export type NavigationGroup = (typeof navigationGroups)[number];
export const mobileDestinations = {
  dashboard: navigationGroups[0].items[0],
  financeOverview: navigationGroups[1].items[0],
  documents: navigationGroups[2].items[0],
};
export const financeNavigation = navigationGroups[1].items;

export function pathIsActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/');
}
