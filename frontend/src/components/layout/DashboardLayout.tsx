import React from 'react';
import api from '../../services/api';
import { Outlet,useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import AIChatWidget from '../../features/ai/AIChatWidget';

export const DashboardLayout: React.FC = () => {
  const {pathname}=useLocation();
  const [error,setError]=React.useState(false);
  const [access,setAccess]=React.useState<{admin:boolean,modules:string[]}>();
  React.useEffect(()=>{
    let live=true;
    const refresh=()=>api.get('/auth/modules').then(r=>{
      if(live){setError(false);setAccess(r.data.data);}
    }).catch(()=>{if(live){setAccess(undefined);setError(true);}});
    void refresh();
    window.addEventListener('focus',refresh);
    return ()=>{live=false;window.removeEventListener('focus',refresh);};
  },[pathname]);
  function allowed(path:string){
    if(!access)return false;
    if(access.admin || path==='/calendar')return true;
    if(path==='/reports')return ['clients','projects','payments'].every(name=>access!.modules.includes(name));
    if(path==='/')return ['clients','projects','payments','invoices'].every(name=>access!.modules.includes(name));
    return access.modules.includes(path==='/activities'?'settings':path.slice(1));
  }
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 transition-theme">
      {/* Sidebar Navigation */}
      <Sidebar allowed={allowed}/>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 md:p-8">
          {error?<p role="alert">Unable to check access. Refresh to retry.</p>:!access?<p role="status">Checking access…</p>:
            allowed(pathname)?<Outlet />:<p role="status">This page requires additional permissions. Choose an available module in the sidebar.</p>}
        </main>
      </div>

      {/* Floating AI Chat Assistant */}
      <AIChatWidget />
    </div>
  );
};

export default DashboardLayout;
