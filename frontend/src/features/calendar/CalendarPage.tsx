import {localTime, monthDays} from './dates';
import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import { calendarService } from '../../services/dataService';
import { Plus, ChevronLeft, ChevronRight, Video, Calendar, Bell } from 'lucide-react';
import toast from 'react-hot-toast';

export const CalendarPage: React.FC = () => {
  const [events, setEvents] = useState<any[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [type, setType] = useState('meeting');
  const [location, setLocation] = useState('');

  const fetchEvents = async () => {
    try {
      const data = await calendarService.getAll();
      setEvents(data);
    } catch (error) {
      toast.error('Failed to load events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const [editing,setEditing]=useState<any>(null);
  const [saving,setSaving]=useState(false);
  const today=localTime(new Date()).slice(0,10);
  const [month,setMonth]=useState(today.slice(0,7));
  const {leading,days}=monthDays(month);
  const shift=(offset:number)=>setMonth(m=>monthDays(m,offset).key);
  const dated=events.map(event=>({event,first:localTime(event.start).slice(0,10),
    last:localTime(new Date(new Date(event.end).getTime()-1)).slice(0,10)}));
  function openForm(ev?:any){
    setEditing(ev); setTitle(ev?.title||''); setDescription(ev?.description||'');
    setStart(ev?localTime(ev.start):''); setEnd(ev?localTime(ev.end):'');
    setLocation(ev?.location||''); setType(ev?.type||'meeting'); setIsAddOpen(true);
  }
  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if(saving) return;
    if(!title.trim() || !start || end<=start) return void toast.error('Enter a title and an end time after the start.');
    setSaving(true);
    try {
      await calendarService.createEvent({
        title,
        description,
        start:start+'+05:30',
        end:end+'+05:30',
        allDay: editing?.allDay || false,
        type: type as any,
        color: type === 'meeting' ? '#2563eb' : '#ef4444',
        attendees: [],
        location,

        createdAt: new Date().toISOString().split('T')[0],
      },editing?.id);
      setMonth(start.slice(0,7)); toast.success('Event saved.');
      setIsAddOpen(false);
      fetchEvents();
      setTitle('');
      setDescription('');
      setStart('');
      setEnd('');
      setLocation('');
    } catch (error) {
      toast.error('Failed to schedule event.');
    } finally { setSaving(false); }
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <PageHeader
        title="Calendar"
        description="Schedule meetings, events, project deadlines, and standups"
        actions={
          <Button onClick={() => openForm()} icon={<Plus className="h-4 w-4" />}>
            Schedule Event
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar List */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm uppercase tracking-wider" aria-live="polite">{new Date(month+'-01T00:00Z').toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})} · IST</h3>
              <div className="flex items-center gap-2">
                <button aria-label="Previous month" title="Previous month" onClick={()=>shift(-1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button aria-label="Next month" title="Next month" onClick={()=>shift(1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-7 text-xs">
                {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><strong className="text-center py-2" key={d}>{d}</strong>)}
                {days.map((day,i)=><div key={day} aria-current={day===today?'date':undefined}
                  style={i===0?{gridColumnStart:leading+1}:undefined}
                  className={'min-w-0 min-h-16 border border-slate-200 dark:border-slate-700 p-1 '+(day===today?'ring-2 ring-inset ring-primary-500 font-bold':'')}>
                  {i+1}
                  {dated.filter(x=>x.first===day || (x.first<day && x.last>=day)).map(({event})=>
                    <button key={event.id} title={event.title} className="block w-full truncate rounded bg-primary-100 text-primary-800 py-1" onClick={()=>openForm(event)}>{event.title}</button>)}
                </div>)}
              </div>
              <h3 className="font-semibold">All events</h3>
              {!events.length && <p>No events scheduled.</p>}
              {events.map((ev) => (
                <Card key={ev.id} hoverEffect className="flex flex-wrap break-all gap-2 items-center justify-between p-5 border-l-4" style={{ borderLeftColor: ev.color }}>
                  <div className="flex items-start gap-4">
                    <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0 font-bold">
                      {ev.type === 'meeting' ? <Video className="h-5 w-5 text-primary-500" /> : <Bell className="h-5 w-5 text-rose-500" />}
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{ev.title}</span>
                      <p className="text-xs text-slate-500">{ev.description}</p>
                      <span className="text-[10px] text-slate-400 font-semibold">{localTime(ev.start).replace('T',' ')+' IST'}</span>
                    </div>
                  </div>
                  <button onClick={()=>openForm(ev)}>Edit</button>
                  <button onClick={async()=>{
                    if (!confirm('Archive this event?')) return;
                    try { await calendarService.deleteEvent(ev.id); await fetchEvents(); }
                    catch { toast.error('Only the event creator can archive it.'); }
                  }}>Archive</button>
                  {ev.location && (
                    <span className="text-xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-xl">
                      {ev.location}
                    </span>
                  )}
                </Card>
              ))}
            </div>
          </div>

          {/* Mini Info Panel */}
          <Card className="h-fit">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm uppercase tracking-wider mb-4">Calendar Guide</h3>
            <ul className="flex flex-col gap-3 text-xs text-slate-600 dark:text-slate-300 font-medium">
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Meetings & standups</li>
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Invoice deadlines</li>
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Team events</li>
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-purple-750" /> Client demonstrations</li>
            </ul>
          </Card>
        </div>
      )}

      {/* Schedule Event Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title={editing?'Edit Event':'Schedule Event'} size="lg">
        <form onSubmit={handleAddEvent} className="flex flex-col gap-4">
          <Input label="Event Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Project Demo" required />
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input type="datetime-local" label="Start Time" value={start} onChange={(e) => setStart(e.target.value)} required />
            <Input type="datetime-local" label="End Time" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Google Meet, Room A" required />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="event-type" className="text-xs font-semibold text-slate-600 dark:text-slate-400">Event Type</label>
              <select id="event-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 rounded-xl text-sm outline-none text-slate-900 dark:text-slate-100 focus:border-primary-500"
              >
                <option value="meeting">Meeting</option>
                <option value="deadline">Deadline</option>
                <option value="reminder">Reminder</option>
                <option value="other">Event</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" type="button" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>Save Event</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CalendarPage;
