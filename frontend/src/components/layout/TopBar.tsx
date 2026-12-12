import {notificationService} from '../../services/dataService';
import type {Notification} from '../../types';
import toast from 'react-hot-toast';
import React, { useState } from 'react';
import { useAppStore } from '../../store/useStore';
import { Bell, Sun, Moon, Search, Plus, Mail } from 'lucide-react';
import Input from '../ui/Input';
import Avatar from '../ui/Avatar';

export const TopBar: React.FC = () => {
  const theme = useAppStore((state) => state.theme);
  const toggleTheme = useAppStore((state) => state.toggleTheme);
  const user = useAppStore((state) => state.user);
  const [notes,setNotes]=useState<Notification[]|null>(null);
  const [open,setOpen]=useState(false);
  async function loadNotes(){
    try {setNotes(await notificationService.getAll());}
    catch {setNotes(null);toast.error('Unable to load notifications.');}
  }
  React.useEffect(()=>{void loadNotes();},[]);
  async function mark(id?:string){
    try {
      if(id) await notificationService.markAsRead(id);
      else await notificationService.markAllRead();
      await loadNotes();
    } catch {toast.error('Could not mark notifications as read.');}
  }
  const [search, setSearch] = useState('');

  return (
    <header className="sticky top-0 z-20 w-full flex items-center justify-between px-2 md:px-6 py-3.5 bg-white/70 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 backdrop-blur-md">
      {/* Title / Search */}
      <div className="flex items-center gap-6 flex-1 max-w-md">
        <div className="w-full">
          <Input
            type="text"
            placeholder="Search anything..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            iconLeft={<Search className="h-4 w-4" />}
            className="!py-2 bg-slate-100/50 dark:bg-slate-800/40 border-transparent hover:border-slate-200 dark:hover:border-slate-800"
          />
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1 md:gap-4">
        {/* Quick Add */}
        <button className="p-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl transition-all duration-200 shadow-md shadow-primary-500/10 active:scale-95">
          <Plus className="h-4 w-4" />
        </button>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Notifications */}
        <button aria-label="Notifications" aria-expanded={open} onClick={()=>{if(!open) void loadNotes();setOpen(!open)}} className="relative p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors">
          <Bell className="h-4 w-4" />
          {notes?.some(n=>!n.read) && <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-rose-500 rounded-full" />}
        </button>

        {open && <section className="absolute right-2 top-full bg-white dark:bg-slate-900 rounded-xl shadow-lg max-h-80 overflow-auto p-4 w-80 max-w-[calc(100vw-5rem)]">
          <h3>Notifications</h3>
          {!notes ? 'Notifications unavailable' : !notes.length ? 'No notifications' : <>
            <button onClick={()=>mark()}>Mark all as read</button>
            {notes.map(n=><button className="block text-left py-2 w-full" key={n.id} disabled={n.read} onClick={()=>mark(n.id)}>
              <span className={n.read?'':'font-bold'}>{n.title}</span><p>{n.message}</p>
            </button>)}
          </>}
        </section>}

        {/* Messages */}
        <button className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors">
          <Mail className="h-4 w-4" />
        </button>

        <div className="h-5 w-px bg-slate-200 dark:bg-slate-800" />

        {/* User Info */}
        <div className="flex items-center gap-3">
          <Avatar name={user?.firstName || 'Admin'} size="sm" src={user?.avatar} />
        </div>
      </div>
    </header>
  );
};

export default TopBar;
