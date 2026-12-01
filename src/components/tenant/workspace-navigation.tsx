'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Package, Settings, ShoppingCart, Users } from 'lucide-react';
import { supportsRetailOperations } from '../../lib/industry/category-features';

export function WorkspaceNavigation({
  categoryName,
  collapsed = false,
  onNavigate,
}: {
  categoryName?: string | null;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || '';
  const previewMatch = pathname.match(/^\/w\/([^/]+)(?:\/|$)/);
  const basePath = previewMatch ? `/w/${previewMatch[1]}` : '';
  const overviewHref = basePath || '/';
  const settingsHref = `${basePath}/settings`;
  const teamHref = `${basePath}/settings/team`;
  const retailHref = `${basePath}/retail`;
  const inventoryHref = `${basePath}/inventory`;
  const inRetail = pathname.endsWith('/retail') || pathname.includes('/retail/');
  const inInventory = pathname.endsWith('/inventory') || pathname.includes('/inventory/');
  const inTeam = pathname === '/settings/team' || pathname.endsWith('/settings/team');
  const inSettings = !inTeam && (pathname === '/settings' || pathname.endsWith('/settings'));

  const items = [
    { href: overviewHref, label: 'Overview', icon: LayoutDashboard, active: !inSettings && !inTeam && !inRetail && !inInventory },
    ...(supportsRetailOperations(categoryName)
      ? [
          { href: retailHref, label: 'Workstation', icon: ShoppingCart, active: inRetail },
          { href: inventoryHref, label: 'Inventory', icon: Package, active: inInventory },
        ]
      : []),
    { href: teamHref, label: 'Team', icon: Users, active: inTeam },
    { href: settingsHref, label: 'Settings', icon: Settings, active: inSettings },
  ];

  return (
    <nav aria-label="Workspace" className="workspace-nav">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={true}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-current={item.active ? 'page' : undefined}
            className={collapsed ? 'justify-center px-0' : ''}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            {!collapsed && item.label}
          </Link>
        );
      })}
    </nav>
  );
}
