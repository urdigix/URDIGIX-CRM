import React from 'react';
import {clientService,projectService,employeeService,invoiceService} from '../../services/dataService';
import Input from './Input';

const sources={
  Client:async()=> (await clientService.getAll()).map(x=>({id:x.id,name:x.company||x.name})),
  Project:async()=> (await projectService.getAll()).map(x=>({id:x.id,name:x.name,parent:x.clientId})),
  Invoice:async()=> (await invoiceService.getAll()).map(x=>({id:x.id,name:x.invoiceNumber,parent:x.clientId})),
  Assignee:async()=> (await employeeService.getAll()).filter(x=>x.userId && x.status==='active')
    .map(x=>({id:x.userId!,name:x.firstName+' '+x.lastName}))
};
export default function RecordPicker({kind,value,onChange,parent}:{kind:keyof typeof sources,value:string,onChange:(id:string)=>void,parent?:string}){
  const [rows,setRows]=React.useState<{id:string,name:string,parent?:string}[]>([]);
  const [status,setStatus]=React.useState('Loading…');
  const [filter,setFilter]=React.useState('');
  React.useEffect(()=>{
    let active=true;
    sources[kind]().then(data=>{if(active){setRows(data);setStatus('');}})
      .catch(()=>{if(active)setStatus('Unable to load records.');});
    return ()=>{active=false;};
  },[kind]);
  const options=rows.filter(r=>(parent===undefined||r.parent===parent) &&
    (r.id===value || (r.name+' '+r.id).toLowerCase().includes(filter.trim().toLowerCase())));
  return <div>
    <Input label={'Find '+kind} type="search" value={filter} onChange={e=>{setFilter(e.target.value);onChange('');}}/>
    <select className="mt-1 w-full max-w-full rounded-lg border p-2 dark:bg-slate-900" aria-label={kind}
      required={kind!=='Assignee'} value={value} onChange={e=>onChange(e.target.value)}>
      <option value="">{kind==='Assignee'?'Unassigned':'Select '+kind}</option>
      {options.map(r=><option key={r.id} value={r.id}>{r.name} · {r.id}</option>)}
    </select>
    <small role="status">{status || (!options.length && (parent===''?'Select a client first':kind==='Assignee'?'No matching linked employees':'No matching records'))}</small>
  </div>;
}
