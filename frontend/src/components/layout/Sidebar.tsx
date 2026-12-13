import api from '../../services/api';
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAppStore } from '../../store/useStore';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  CheckSquare,
  FileText,
  CreditCard,
  UserCog,
  CalendarDays,
  FolderOpen,
  StickyNote,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import Avatar from '../ui/Avatar';

export const Sidebar: React.FC<{allowed:(path:string)=>boolean}> = ({allowed}) => {
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const user = useAppStore((state) => state.user);
  const logout = useAppStore((state) => state.logout);

  const navItems = [
    { name: 'Dashboard', path: '/', icon: <LayoutDashboard className="h-5 w-5" /> },
    { name: 'Clients', path: '/clients', icon: <Users className="h-5 w-5" /> },
    { name: 'Projects', path: '/projects', icon: <FolderKanban className="h-5 w-5" /> },
    { name: 'Tasks', path: '/tasks', icon: <CheckSquare className="h-5 w-5" /> },
    { name: 'Invoices', path: '/invoices', icon: <FileText className="h-5 w-5" /> },
    { name: 'Payments', path: '/payments', icon: <CreditCard className="h-5 w-5" /> },
    { name: 'Team', path: '/employees', icon: <UserCog className="h-5 w-5" /> },
    { name: 'Calendar', path: '/calendar', icon: <CalendarDays className="h-5 w-5" /> },
    { name: 'Documents', path: '/documents', icon: <FolderOpen className="h-5 w-5" /> },
    { name: 'Activities', path: '/activities', icon: <StickyNote className="h-5 w-5" /> },
    { name: 'Reports', path: '/reports', icon: <BarChart3 className="h-5 w-5" /> },
    { name: 'Settings', path: '/settings', icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <aside
      className={clsx(
        'sidebar-gradient h-screen flex flex-col justify-between transition-colors duration-300 relative text-slate-400 select-none z-30',
        sidebarCollapsed ? 'w-16 md:w-20 shrink-0' : 'w-16 md:w-64 shrink-0'
      )}
    >
      {/* Top logo */}
      <div className="flex items-center justify-between px-5 py-6 border-b border-slate-800">
        <div className="flex items-center gap-3 overflow-hidden">
          <img src="/logo.png" alt="URDIGIX Logo" className="h-10 object-contain drop-shadow-md" />
          {!sidebarCollapsed && (
            <div className="hidden md:flex md:flex-col">
              <span className="text-white font-black text-sm tracking-widest uppercase">URDIGIX</span>
              <span className="text-[10px] text-slate-500 font-bold tracking-wider uppercase">SOLUTIONS</span>
            </div>
          )}
        </div>
        <button aria-label="Toggle sidebar" title="Toggle sidebar"
          onClick={toggleSidebar}
          className="hidden md:block absolute -right-3.5 top-8 bg-slate-900 border border-slate-800 p-1.5 rounded-full text-slate-400 hover:text-white shrink-0 hover:bg-slate-800 transition-colors shadow-lg"
        >
          {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Nav list */}
      <nav className="flex-1 overflow-y-auto py-5 px-3 flex flex-col gap-1.5">
        {navItems.filter(item=>allowed(item.path)).map((item) => (
          <NavLink
            key={item.name}
            to={item.path} aria-label={item.name} title={item.name}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-4 px-2 md:px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 hover:text-white group',
                isActive
                  ? 'bg-primary-600 text-white shadow-md shadow-primary-500/10'
                  : 'hover:bg-slate-800/60'
              )
            }
          >
            <span className="shrink-0 group-hover:scale-105 transition-transform">{item.icon}</span>
            {!sidebarCollapsed && <span className="hidden md:inline truncate">{item.name}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Footer Profile */}
      <div className="p-4 border-t border-slate-800 flex flex-col gap-3">
        <div className="flex items-center gap-3 overflow-hidden">
          <Avatar name={user?.firstName || 'Admin'} size="sm" src={user?.avatar} />
          {!sidebarCollapsed && (
            <div className="hidden md:flex md:flex-col truncate">
              <span className="text-white font-bold text-sm leading-tight">
                {user?.firstName} {user?.lastName}
              </span>
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                {user?.role || user?.roles?.[0] || 'User'}
              </span>
            </div>
          )}
        </div>

        <button
          aria-label="Logout" onClick={async()=>{try {await api.post('/auth/logout');} catch {window.alert('Server logout could not be confirmed.');} finally {logout();}}}
          className="flex items-center gap-4 px-2 md:px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-all duration-200"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!sidebarCollapsed && <span className="hidden md:inline">Logout</span>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
