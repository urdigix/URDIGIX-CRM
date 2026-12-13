import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import type {Document as Item} from '../../types';
import { documentService } from '../../services/dataService';
import { Plus, Folder, File, Upload, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export const DocumentsPage: React.FC = () => {
  const [documents, setDocuments] = useState<Item[]>([]);
  const [current,setCurrent]=useState<string>();
  const folder=documents.find(d=>d.id===current);
  const visible=documents.filter(d=>d.parentId===folder?.id);
  const [editing,setEditing]=useState<Item>();
  const [name,setName]=useState('');
  const [destination,setDestination]=useState('');
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<{name:string,text?:string,image?:string}>();
  useEffect(()=>()=>{if(preview?.image)URL.revokeObjectURL(preview.image);},[preview]);
  async function show(doc:Item){
    if(busy)return;
    setBusy(true);
    try{
      const blob=await documentService.preview(doc.id);
      if(doc.mimeType?.startsWith('text/'))setPreview({name:doc.name,text:await blob.slice(0,65536).text()+(blob.size>65536?'…':'')});
      else if(['image/jpeg','image/png'].includes(doc.mimeType||''))setPreview({name:doc.name,image:URL.createObjectURL(blob.slice(0,blob.size,doc.mimeType))});
    }catch{toast.error('Preview unavailable.');}
    finally{setBusy(false);}
  }
  async function revise(e:React.FormEvent){
    e.preventDefault();
    if(!editing||busy)return;
    setBusy(true);
    try{
      await documentService.revise(editing.id,name,destination||null);
      setEditing(undefined);await fetchDocuments();toast.success('Changes saved.');
    }catch{toast.error('Check the destination and keep the original file extension.');}
    finally{setBusy(false);}
  }
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchDocuments = async () => {
    try {
      const data = await documentService.getAll();
      setDocuments(data);
    } catch (error) {
      toast.error('Failed to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()||busy) return;
    setBusy(true);
    try {
      await documentService.createFolder(folderName,current);
      toast.success('Folder created successfully!');
      setIsFolderModalOpen(false);
      setFolderName('');
      fetchDocuments();
    } catch (error) {
      toast.error('Failed to create folder.');
    }finally{setBusy(false);}
  };

  const versionId=React.useRef('');
  const fileInput = React.useRef<HTMLInputElement>(null);
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file||busy) return;
    setBusy(true);
    e.target.value = '';
    const data = new FormData();
    data.append('file', file);
    if(current && !versionId.current)data.append('parentId',current);
    try {
      if(versionId.current) await documentService.newVersion(versionId.current,data);
      else await documentService.upload(data);
      toast.success('File uploaded.');
      await fetchDocuments();
    } catch {
      toast.error('Upload failed. Check the file type and size.');
    }finally{setBusy(false);}
  };

  const handleDelete = async (id: string) => {
    if(!confirm('Archive this item? Folders must be empty.'))return;
    try {
      await documentService.delete(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      toast.success('Document archived.');
    } catch (error) {
      toast.error('Archive failed. Check permissions and empty the folder first.');
    }
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <PageHeader
        title="Documents"
        description="Share, upload, and store files, statements, and handbooks securely"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setIsFolderModalOpen(true)} icon={<Plus className="h-4 w-4" />}>
              New Folder
            </Button>
            <input aria-label="Upload document" hidden type="file" ref={fileInput} onChange={handleFileUpload} accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.txt,.csv" />
            <Button onClick={() => {versionId.current="";fileInput.current?.click()}} icon={<Upload className="h-4 w-4" />}>
              Upload File
            </Button>
          </div>
        }
      />

      {folder && <div className="flex flex-wrap gap-3 break-all"><button className="text-primary-600" onClick={()=>setCurrent(folder.parentId)}>Back</button>{folder.name}</div>}
      {busy && <p role="status">Working…</p>}
      {!loading && !visible.length && <p>No items here.</p>}
      {loading ? (
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {visible.map((doc) => (
            <Card key={doc.id} hoverEffect className="flex flex-col justify-between p-4">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl ${doc.type === 'folder' ? 'bg-amber-50 text-amber-500 dark:bg-amber-500/10' : 'bg-blue-50 text-blue-500 dark:bg-blue-500/10'}`}>
                  {doc.type === 'folder' ? <Folder className="h-5 w-5" /> : <File className="h-5 w-5" />}
                </div>
                <div className="flex flex-col truncate">
                  <span className="font-bold text-slate-800 dark:text-white text-sm truncate">{doc.name}</span>
                  <span className="text-[10px] text-slate-400 font-semibold">{doc.type === 'folder' ? 'Folder' : `${((doc.size||0) / 1024 / 1024).toFixed(2)} MB`}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 items-center justify-between mt-4 border-t border-slate-100 dark:border-slate-800 pt-2 text-[10px] text-slate-400 font-semibold">
                {doc.type==='folder' && <button onClick={()=>setCurrent(doc.id)}>Open</button>}
                {['text/plain','text/csv','image/jpeg','image/png'].includes(doc.mimeType||'') && <button onClick={()=>show(doc)}>Preview</button>}
                <button onClick={()=>{setEditing(doc);setName(doc.name);setDestination(doc.parentId||'');}}>Rename or move</button>
                <span>By: {doc.uploadedByName}</span>
                {doc.type !== 'folder' && <button onClick={()=>{versionId.current=doc.id;fileInput.current?.click()}}>New version</button>}
                {doc.type !== 'folder' && <button onClick={() => documentService.download(doc.id,doc.name).catch(() => toast.error('Download failed.'))}>Download</button>}
                <button aria-label="Archive document" title="Archive document" onClick={() => handleDelete(doc.id)} className="text-rose-500 hover:text-rose-600 p-1">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={!!preview} title={preview?.name||'Preview'} onClose={()=>setPreview(undefined)}>
        {preview?.image?<img src={preview.image} alt={preview.name}/>:<pre className="whitespace-pre-wrap break-all">{preview?.text}</pre>}
      </Modal>
      <Modal isOpen={!!editing} title="Rename or move" onClose={()=>setEditing(undefined)}>
        <form onSubmit={revise} className="grid gap-4">
          <Input label="Item name" value={name} required maxLength={200} onChange={e=>setName(e.target.value)}/>
          <label>Destination
            <select className="w-full p-2 dark:bg-slate-900" value={destination} onChange={e=>setDestination(e.target.value)}>
              <option value="">Root</option>
              {documents.filter(d=>d.type==='folder' && d.id!==editing?.id && d.projectId===editing?.projectId).map(d=>
                <option key={d.id} value={d.id}>{d.name} · {d.id.slice(0,8)}</option>)}
            </select>
          </label>
          <Button type="submit" loading={busy}>Save changes</Button>
        </form>
      </Modal>
      {/* New Folder Modal */}
      <Modal isOpen={isFolderModalOpen} onClose={() => setIsFolderModalOpen(false)} title="Create New Folder" size="sm">
        <form onSubmit={handleCreateFolder} className="flex flex-col gap-4">
          <Input label="Folder Name" value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="e.g. Design, Invoices" required />
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" type="button" onClick={() => setIsFolderModalOpen(false)}>Cancel</Button>
            <Button loading={busy} type="submit">Create Folder</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default DocumentsPage;
