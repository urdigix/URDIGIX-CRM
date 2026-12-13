import React,{useEffect,useState} from 'react';
import {settingsService} from '../../services/dataService';
import toast from 'react-hot-toast';

export default function Access(){
  const [data,setData]=useState<any>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{settingsService.getRolePermissions().then(setData).catch(()=>toast.error('Access settings unavailable.'));},[]);
  async function change(fields:object){
    setBusy(true);
    try {
      await settingsService.updateRolePermissions(fields);
      setData(await settingsService.getRolePermissions());
    } catch {toast.error('Could not confirm access. Reload settings.');}
    finally {setBusy(false);}
  }
  if(!data)return null;
  const root=data.roles.find((r:any)=>r.name==='SUPER_ADMIN');
  return <div className="grid gap-3">
    <details>
      <summary className="font-semibold cursor-pointer">Link employee accounts</summary>
      <p className="my-2 text-sm">Only active employees and unlinked accounts with matching emails can be connected.</p>
      {data.employees.map((employee:any)=>{
        const account=data.users.find((u:any)=>!u.employee && u.email.toLowerCase()===employee.email.toLowerCase());
        return <div key={employee.id} className="flex flex-wrap gap-2 py-2 text-sm break-all">
          {employee.employeeId} · {employee.email}
          {account?<button className="text-primary-600" disabled={busy} onClick={async()=>{
            if(!confirm('Link '+employee.employeeId+' to '+account.email+' for task assignment?'))return;
            setBusy(true);
            try{
              await settingsService.linkEmployee(employee.id,account.id);
              setData(await settingsService.getRolePermissions());
              toast.success('Employee linked.');
            }catch{toast.error('Could not confirm the link. Refresh to check the account.');}
            finally{setBusy(false);}
          }}>Link account</button>:<span>No matching account</span>}
        </div>;
      })}
      {!data.employees.length && <p>No unlinked active employees.</p>}
    </details>
    {data.roles.filter((r:any)=>r.name!=='SUPER_ADMIN').map((role:any)=>
    <details key={role.id}>
      <summary className="font-semibold cursor-pointer">{role.name}</summary>
      <fieldset disabled={busy} className="grid gap-2 md:grid-cols-2">
        <legend>Permissions</legend>
        {data.permissions.map((p:any)=><label key={p.id}>
          <input type="checkbox" checked={role.permissions.some((x:any)=>x.permissionId===p.id)}
            onChange={e=>change({roleId:role.id,permissionId:p.id,enabled:e.target.checked})}/> {p.module} / {p.action}
        </label>)}
      </fieldset>
      <fieldset disabled={busy} className="grid gap-2">
        <legend>Users</legend>
        {data.users.filter((u:any)=>!u.roles.some((r:any)=>r.roleId===root?.id)).map((u:any)=><label key={u.id}>
          <input type="checkbox" checked={u.roles.some((x:any)=>x.roleId===role.id)}
            onChange={e=>change({roleId:role.id,userId:u.id,enabled:e.target.checked})}/> {u.email}
        </label>)}
      </fieldset>
    </details>)}</div>;
}
