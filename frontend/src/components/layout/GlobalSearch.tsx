import React from 'react';
import {Search} from 'lucide-react';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import {clientService,projectService,taskService,employeeService,invoiceService,documentService} from '../../services/dataService';

const sources={Clients:clientService,Projects:projectService,Tasks:taskService,
  Employees:employeeService,Invoices:invoiceService,Documents:documentService};
type Hit={module:string,id:string,label:string,details:[string,string][]};
function describe(module:string,row:Record<string,unknown>):Hit{
  const label=String(row.invoiceNumber || row.name || row.title || [row.firstName,row.lastName].join(' '));
  const details=Object.entries(row).filter(([k,v])=>['company','email','phone','status','projectName','clientName',
    'assigneeName','department','designation','dueDate','total','type','mimeType','description'].includes(k)
    && (typeof v==='string'||typeof v==='number') && v!=='').map(([k,v]):[string,string]=>[k,String(v)]);
  return {module,id:String(row.id),label,details};
}
export default function GlobalSearch(){
  const [query,setQuery]=React.useState('');
  const [hits,setHits]=React.useState<Hit[]>([]);
  const [status,setStatus]=React.useState('');
  const [index,setIndex]=React.useState(0);
  const [selected,select]=React.useState<Hit>();
  const term=query.trim().toLowerCase();
  React.useEffect(()=>{
    setIndex(0);setHits([]);setStatus(term?'Searching…':'');
    if(!term)return;
    let current=true;
    const timer=setTimeout(async()=>{
      const results=await Promise.allSettled(Object.entries(sources).map(async ([module,service])=>
        (await service.getAll()).map(row=>describe(module,{...row})).filter(hit=>
          [hit.label,hit.id,...hit.details.map(d=>d[1])].some(s=>s.toLowerCase().includes(term))).slice(0,8)));
      if(!current)return;
      const rows=results.flatMap(r=>r.status==='fulfilled'?r.value:[]);
      setHits(rows);
      setStatus(results.some(r=>r.status==='rejected' && r.reason?.response?.status!==403)?
        'Some results unavailable':rows.length?'':'No matching records');
    },300);
    return ()=>{current=false;clearTimeout(timer);};
  },[term]);
  function open(hit:Hit){select(hit);setQuery('');}
  return <div className="relative min-w-0 flex-1 max-w-md" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQuery('');}}>
    <Input aria-label="Search CRM" placeholder="Search anything..." iconLeft={<Search size={16}/>}
      value={query} onChange={e=>setQuery(e.target.value)} className="!py-2"
      role="combobox" autoComplete="off" aria-expanded={!!term} aria-controls="matches"
      aria-activedescendant={hits.length?'hit-'+index:undefined}
      onKeyDown={e=>{
        if(e.key==='Escape')setQuery('');
        if(!hits.length)return;
        if(e.key==='Enter'){e.preventDefault();open(hits[index]);}
        if(['ArrowDown','ArrowUp'].includes(e.key)){
          e.preventDefault();
          const next=(index+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;
          setIndex(next);
          document.getElementById('hit-'+next)?.scrollIntoView({block:'nearest'});
        }
      }}/>
    {term && <div className="absolute z-40 mt-2 max-h-[55vh] w-[min(22rem,78vw)] overflow-auto rounded-xl bg-white p-2 shadow-lg dark:bg-slate-900">
      <div role="status">{status}</div>
      <div role="listbox" id="matches" aria-label="Search results">
        {hits.map((hit,i)=><button key={hit.module+hit.id} id={'hit-'+i} role="option" aria-selected={i===index}
          onMouseDown={e=>e.preventDefault()} onClick={()=>open(hit)}
          className={'block w-full break-words rounded p-2 text-left text-sm '+(i===index?'bg-primary-100 text-primary-900':'')}>
          {hit.module} · {hit.label} · {hit.id.slice(0,8)}</button>)}
      </div>
    </div>}
    <Modal isOpen={!!selected} title={selected?.module||''} onClose={()=>select(undefined)}>
      {selected && <article className="break-words"><h2>{selected.label}</h2><small>{selected.id}</small>
        {selected.details.map(([k,v])=><p key={k}><strong>{k}</strong> {v}</p>)}</article>}
    </Modal>
  </div>;
}
