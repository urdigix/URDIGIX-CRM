const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
export const localTime = (date:string | Date) => clock.format(new Date(date)).replace(' ','T');
export function monthDays(month:string, offset=0){
  const first=new Date(month+'-01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth()+offset);
  const last=new Date(first);
  last.setUTCMonth(last.getUTCMonth()+1,0);
  const key=first.toISOString().slice(0,7);
  return {key, leading:first.getUTCDay(), days:Array.from({length:last.getUTCDate()},(_,i)=>key+'-'+String(i+1).padStart(2,'0'))};
}
