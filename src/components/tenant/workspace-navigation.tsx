'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, BookOpen, Briefcase, History, LayoutDashboard, Package, Receipt, Settings, ShoppingCart, UserCheck, Users } from 'lucide-react';
import { supportsRetailOperations } from '../../lib/industry/category-features';

export function WorkspaceNavigation({
  categoryName,
  collapsed = false,
  isOwner = true,
  featureAccess,
  onNavigate,
}: {
  categoryName?: string | null;
  collapsed?: boolean;
  isOwner?: boolean;
  featureAccess?: string[] | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || '';
  const previewMatch = pathname.match(/^\/w\/([^/]+)(?:\/|$)/);
  const basePath = previewMatch ? `/w/${previewMatch[1]}` : '';
  const overviewHref = basePath || '/';
  const settingsHref = `${basePath}/settings`;
  const teamHref = `${basePath}/settings/team`;
  const retailHref = `${basePath}/retail`;
  const salesHref = `${basePath}/sales`;
  const customersHref = `${basePath}/customers`;
  const inventoryHref = `${basePath}/inventory`;
  const reportsHref = `${basePath}/reports`;
  const activityHref = `${basePath}/activity`;
  const enginesHref = `${basePath}/engines`;
  const financeHref = `${basePath}/finance`;
  const inRetail = pathname.endsWith('/retail') || pathname.includes('/retail/');
  const inSales = pathname.endsWith('/sales') || pathname.includes('/sales/');
  const inCustomers = pathname.endsWith('/customers') || pathname.includes('/customers/');
  const inInventory = pathname.endsWith('/inventory') || pathname.includes('/inventory/');
  const inReports = pathname.endsWith('/reports') || pathname.includes('/reports/');
  const inActivity = pathname.endsWith('/activity') || pathname.includes('/activity/');
  const inEngines = pathname.endsWith('/engines') || pathname.includes('/engines/');
  const inFinance = pathname.endsWith('/finance') || pathname.includes('/finance/');
  const inTeam = pathname === '/settings/team' || pathname.endsWith('/settings/team');
  const inSettings = !inTeam && (pathname === '/settings' || pathname.endsWith('/settings'));

  const allItems = [
    { key: 'overview', href: overviewHref, label: 'Overview', icon: LayoutDashboard, active: pathname === overviewHref },
    { key: 'pos', href: retailHref, label: 'POS', icon: ShoppingCart, active: inRetail },
    { key: 'sales', href: salesHref, label: 'Sales', icon: Receipt, active: inSales },
    { key: 'customers', href: customersHref, label: 'Customers', icon: UserCheck, active: inCustomers },
    ...(supportsRetailOperations(categoryName)
      ? [
          { key: 'inventory', href: inventoryHref, label: 'Inventory', icon: Package, active: inInventory },
          { key: 'reports', href: reportsHref, label: 'Reports', icon: BarChart3, active: inReports },
          { key: 'activity', href: activityHref, label: 'Activity', icon: History, active: inActivity },
        ]
      : []),
    { key: 'team', href: teamHref, label: 'Team', icon: Users, active: inTeam },
    { key: 'settings', href: settingsHref, label: 'Settings', icon: Settings, active: inSettings },
  ];

  const allowed = Array.isArray(featureAccess) ? featureAccess : ['pos'];
  const items = isOwner ? allItems : allItems.filter((item) => allowed.includes(item.key));

  return (
    <nav aria-label="Workspace" className="workspace-nav">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-current={item.active ? 'page' : undefined}
            style={
              item.active
                ? { background: 'linear-gradient(to right, #0ea5e9, #2563eb)', color: '#ffffff' }
                : undefined
            }
            className={`rounded-xl transition ${
              item.active
                ? 'font-semibold shadow-sm'
                : 'hover:bg-sky-50 hover:text-sky-700'
            } ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            {!collapsed && item.label}
          </Link>
        );
      })}
    </nav>
  );
}
