import {invoiceAmounts} from './amounts';
import RecordPicker from '../../components/ui/RecordPicker';
import {localTime} from '../calendar/dates';
const money=(row:any,n:number)=>n.toLocaleString('en-IN',{style:'currency',currency:row.currency||'INR'});
import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/common/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import { invoiceService } from '../../services/dataService';
import { Plus, Download } from 'lucide-react';
import toast from 'react-hot-toast';

export const InvoicesPage: React.FC = () => {
  const [submitting,setSubmitting]=useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Form states
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [total, setTotal] = useState('');
  const [discount,setDiscount]=useState('0');
  const [tax,setTax]=useState('0');
  const amounts=invoiceAmounts(Number(total),Number(discount),Number(tax));

  const fetchInvoices = async () => {
    try {
      const data = await invoiceService.getAll();
      setInvoices(data);
    } catch (error) {
      toast.error('Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  const handleAddInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if(submitting)return;
    setSubmitting(true);
    try {
      await invoiceService.create({
        invoiceNumber,
        clientId: selectedClientId,
        projectId: selectedProjectId,
        issueDate,
        dueDate,
        subtotal:Number(total),discountRate:Number(discount),taxRate:Number(tax),total:amounts.total,
        paidAmount: 0,
        status: 'draft',
        createdAt: new Date().toISOString().split('T')[0],
      });
      toast.success('Invoice created successfully!');
      setIsAddOpen(false);
      fetchInvoices();
      setInvoiceNumber('');
      setSelectedClientId('');
      setSelectedProjectId('');
      setIssueDate('');
      setDueDate('');
      setTotal('');setDiscount('0');setTax('0');
    } catch (error) {
      toast.error('Failed to create invoice.');
    } finally { setSubmitting(false); }
  };

  const changeInvoice = async (row:any,cancel:boolean) => {
    try {
      if (cancel) {
        if (!confirm('Cancel unpaid invoice '+row.invoiceNumber+'?')) return;
        await invoiceService.delete(row.id);
      } else {
        const date=prompt('New due date (YYYY-MM-DD)',row.dueDate);
        if (!date) return;
        await invoiceService.update(row.id,date);
      }
      await fetchInvoices();
    } catch { toast.error('Unable to change invoice. Check the date and payment status.'); }
  };

  const columns = [
    { header: 'Invoice #', accessor: (row: any) => <span className="font-bold">{row.invoiceNumber}</span> },
    { header: 'Client', accessor: 'clientName' as const },
    { header: 'Project', accessor: 'projectName' as const },
    { header: 'Issue Date', accessor: 'issueDate' as const },
    { header: 'Due Date', accessor: 'dueDate' as const },
    { header: 'Amount', accessor: (row: any) => <span>{money(row,row.total)}</span> },
    { header: 'Paid', accessor:(row:any)=>money(row,row.paidAmount) },
    { header: 'Balance', accessor:(row:any)=>['cancelled','refunded'].includes(row.status)?'—':money(row,Math.max(0,row.total-row.paidAmount)) },
    { header: 'Status', accessor: (row: any) => <div><StatusBadge status={row.status} />
      {['sent','viewed','partially_paid'].includes(row.status) && row.paidAmount<row.total && row.dueDate && row.dueDate<localTime(new Date()).slice(0,10) && <StatusBadge status="overdue"/>}
    </div> },
    {
      header: 'Actions',
      accessor: (row: any) => (
        <div className="flex gap-2">
          <button onClick={() => changeInvoice(row,false)}>Due date</button>
          <button onClick={() => changeInvoice(row,true)}>Cancel</button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => invoiceService.pdf(row.id).catch(()=>toast.error('PDF download failed.'))}
          icon={<Download className="h-3.5 w-3.5" />}
        >
          PDF
        </Button></div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <PageHeader
        title="Invoices"
        description="Create invoices, review balances and manage due dates"
        actions={
          <Button onClick={() => setIsAddOpen(true)} icon={<Plus className="h-4 w-4" />}>
            Create Invoice
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
        </div>
      ) : (
        <DataTable data={invoices} columns={columns} searchKey="invoiceNumber" searchPlaceholder="Search invoices by invoice number..." />
      )}

      {/* Create Invoice Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Create New Invoice" size="lg">
        <form onSubmit={handleAddInvoice} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Invoice Number" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="INV-2025-001" required />
            <RecordPicker kind="Client" value={selectedClientId} onChange={id=>{setSelectedClientId(id);setSelectedProjectId('');}}/>
          </div>
          <RecordPicker kind="Project" value={selectedProjectId} onChange={setSelectedProjectId} parent={selectedClientId}/>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input type="date" label="Issue Date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
            <Input type="date" label="Due Date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>
          <Input type="number" min="0" step="0.01" max="9999999999999.99" label="Subtotal (INR)" value={total} onChange={(e) => setTotal(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input type="number" label="Discount (%)" min="0" max="100" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)} required/>
            <Input type="number" label="Tax after discount (%)" min="0" max="100" step="0.01" value={tax} onChange={e=>setTax(e.target.value)} required/>
          </div>
          <output aria-live="polite" className="text-sm">Discount ₹{amounts.discount.toFixed(2)} · Tax ₹{amounts.tax.toFixed(2)} · Total ₹{amounts.total.toFixed(2)}</output>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" type="button" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button loading={submitting} type="submit">Create Invoice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default InvoicesPage;
