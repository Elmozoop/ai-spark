import { Activity, FileText, LayoutDashboard, Settings, Users } from 'lucide-react';

export const DASHBOARD_LINKS = [
  { name: 'Verify', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Scan history', href: '/dashboard/documents', icon: FileText },
  { name: 'Risk analytics', href: '/dashboard/analytics', icon: Activity },
  { name: 'Team Hub', href: '/dashboard/team', icon: Users },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
];
