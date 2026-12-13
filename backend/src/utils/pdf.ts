import PDFDocument from 'pdfkit';
import { Decimal } from '@prisma/client/runtime/library';

interface InvoiceData {
  invoiceNumber: string;
  issueDate: Date;
  dueDate: Date;
  status: string;
  subtotal: Decimal;
  taxRate: Decimal;
  taxAmount: Decimal;
  discountRate: Decimal;
  discountAmount: Decimal;
  totalAmount: Decimal;
  paidAmount: Decimal;
  currency: string;
  notes: string | null;
  termsConditions: string | null;
  client: {
    companyName: string;
    contactPerson: string;
    email: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string;
    postalCode: string | null;
    gstNumber: string | null;
  };
  items: {
    description: string;
    quantity: Decimal;
    unitPrice: Decimal;
    taxRate: Decimal;
    taxAmount: Decimal;
    totalPrice: Decimal;
    sortOrder: number;
  }[];
}

function formatCurrencyValue(amount: Decimal | number, currency: string = 'INR'): string {
  const num = typeof amount === 'number' ? amount : Number(amount);
  const symbol = currency+' ';
  return `${symbol}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDateValue(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    timeZone:'Asia/Kolkata',day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateInvoicePDF(invoice: InvoiceData,company?:Partial<{name:string,email:string,phone:string,address:string,city:string,state:string,pincode:string}>): PDFDocument {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });

  // Never invent seller identification. Use the current shared profile.
  doc.fontSize(15).font('Helvetica-Bold').text(company?.name?.trim() || 'Seller profile incomplete',50,50,{width:280});
  doc.fontSize(9).font('Helvetica').fillColor('#666666');
  if(company){
    for(const line of [company.address,[company.city,company.state,company.pincode].filter(Boolean).join(', '),company.email,company.phone]){
      if(line)doc.text(line,50,doc.y+3,{width:280});
    }
  }
  const sellerBottom=doc.y;
  // Invoice Title
  doc.fontSize(28).fillColor('#1a1a2e').font('Helvetica-Bold').text('INVOICE', 400, 50, { align: 'right' });

  // Invoice Details Box
  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  doc.text(`Invoice #: ${invoice.invoiceNumber}`, 350, 90, { align: 'right' });
  doc.text(`Issue Date: ${formatDateValue(invoice.issueDate)}`, 350, 105, { align: 'right' });
  doc.text(`Due Date: ${formatDateValue(invoice.dueDate)}`, 350, 120, { align: 'right' });
  doc.text(`Status: ${invoice.status}`, 350, 135, { align: 'right' });

  let y=Math.max(155,sellerBottom+12);
  doc.moveTo(50,y).lineTo(545,y).strokeColor('#dddddd').lineWidth(1).stroke();
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#1a1a2e').text('Bill To:',50,y+12);
  doc.fontSize(10).text(invoice.client.companyName,50,doc.y+3,{width:490});
  doc.font('Helvetica');
  const c=invoice.client;
  for(const line of [c.contactPerson,c.address,[c.city,c.state,c.postalCode].filter(Boolean).join(', '),c.country,c.email,
    c.phone && 'Phone: '+c.phone,c.gstNumber && 'GSTIN: '+c.gstNumber]){
    if(line)doc.text(line,50,doc.y+2,{width:490});
  }
  y=Math.max(doc.y+20,310);
  if(y>700){doc.addPage();y=50;}
  // Table Header
  const tableTop = y;
  doc.rect(50, tableTop, 495, 25).fill('#1a1a2e');
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#ffffff');
  doc.text('#', 58, tableTop + 7, { width: 25 });
  doc.text('Description', 85, tableTop + 7, { width: 200 });
  doc.text('Qty', 290, tableTop + 7, { width: 50, align: 'right' });
  doc.text('Unit Price', 345, tableTop + 7, { width: 70, align: 'right' });
  doc.text('Tax', 420, tableTop + 7, { width: 40, align: 'right' });
  doc.text('Total', 465, tableTop + 7, { width: 75, align: 'right' });

  // Table Rows
  y = tableTop + 25;
  const sortedItems = [...invoice.items].sort((a, b) => a.sortOrder - b.sortOrder);

  sortedItems.forEach((item, index) => {
    doc.fontSize(9).font('Helvetica');
    const height=Math.max(22,12+doc.heightOfString(item.description,{width:200}),
      12+doc.heightOfString(formatCurrencyValue(item.unitPrice,invoice.currency),{width:70}),
      12+doc.heightOfString(formatCurrencyValue(item.totalPrice,invoice.currency),{width:75}));
    if(y+height>745){doc.addPage();y=50;}
    const rowColor = index % 2 === 0 ? '#f9f9f9' : '#ffffff';
    doc.rect(50, y, 495, height).fill(rowColor);

    doc.fontSize(9).font('Helvetica').fillColor('#333333');
    doc.text(`${index + 1}`, 58, y + 6, { width: 25 });
    doc.text(item.description, 85, y + 6, { width: 200 });
    doc.text(Number(item.quantity).toString(), 290, y + 6, { width: 50, align: 'right' });
    doc.text(formatCurrencyValue(item.unitPrice, invoice.currency), 345, y + 6, {
      width: 70,
      align: 'right',
    });
    doc.text(Number(invoice.taxRate)>0?"-":`${Number(item.taxRate)}%`, 420, y + 6, { width: 40, align: 'right' });
    doc.text(formatCurrencyValue(item.totalPrice, invoice.currency), 465, y + 6, {
      width: 75,
      align: 'right',
    });
    y += height;
  });

  // Table bottom line
  doc.moveTo(50, y).lineTo(545, y).strokeColor('#dddddd').lineWidth(1).stroke();

  // ---- Totals ----
  y += 15;
  if(y>590){doc.addPage();y=50;}
  const totalsX = 290;
  const totalsValueX = 380;
  const totalsWidth = 160;

  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  doc.text('Subtotal:', totalsX, y, { width: 80 });
  doc.text(formatCurrencyValue(invoice.subtotal, invoice.currency), totalsValueX, y, {
    width: totalsWidth,
    align: 'right',
  });
  y += 18;

  if (Number(invoice.discountRate) > 0) {
    doc.text(`Discount (${Number(invoice.discountRate)}%):`, totalsX, y, { width: 80 });
    doc.text(`-${formatCurrencyValue(invoice.discountAmount, invoice.currency)}`, totalsValueX, y, {
      width: totalsWidth,
      align: 'right',
    });
    y += 18;
  }

  if (Number(invoice.taxRate) > 0) {
    doc.text(`Tax (${Number(invoice.taxRate)}%):`, totalsX, y, { width: 80 });
    doc.text(formatCurrencyValue(invoice.taxAmount, invoice.currency), totalsValueX, y, {
      width: totalsWidth,
      align: 'right',
    });
    y += 18;
  }

  // Total line
  doc.moveTo(totalsX, y).lineTo(545, y).strokeColor('#1a1a2e').lineWidth(1).stroke();
  y += 8;

  doc.fontSize(12).font('Helvetica-Bold').fillColor('#1a1a2e');
  doc.text('Total:', totalsX, y, { width: 80 });
  doc.text(formatCurrencyValue(invoice.totalAmount, invoice.currency), totalsValueX, y, {
    width: totalsWidth,
    align: 'right',
  });
  y += 20;

  if (Number(invoice.paidAmount) > 0) {
    doc.fontSize(10).font('Helvetica').fillColor('#22c55e');
    doc.text('Paid:', totalsX, y, { width: 80 });
    doc.text(formatCurrencyValue(invoice.paidAmount, invoice.currency), totalsValueX, y, {
      width: totalsWidth,
      align: 'right',
    });
    y += 18;

    const balance = Number(invoice.totalAmount) - Number(invoice.paidAmount);
    doc.font('Helvetica-Bold').fillColor(balance > 0 ? '#ef4444' : '#22c55e');
    doc.text('Balance Due:', totalsX, y, { width: 80 });
    doc.text(formatCurrencyValue(balance, invoice.currency), totalsValueX, y, {
      width: totalsWidth,
      align: 'right',
    });
    y += 20;
  }

  // ---- Notes ----
  if (invoice.notes) {
    y = Math.max(y + 10, y);
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#1a1a2e').text('Notes:', 50, y);
    y += 15;
    doc.fontSize(9).font('Helvetica').fillColor('#666666').text(invoice.notes, 50, y, { width: 300 });
    y += doc.heightOfString(invoice.notes, { width: 300 }) + 10;
  }

  // ---- Terms & Conditions ----
  if (invoice.termsConditions) {
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#1a1a2e').text('Terms & Conditions:', 50, y);
    y += 15;
    doc.fontSize(8).font('Helvetica').fillColor('#666666').text(invoice.termsConditions, 50, y, {
      width: 495,
    });
  }

  if(doc.y>725)doc.addPage();
  doc.fontSize(8).fillColor('#666666').font('Helvetica').text('Thank you for your business!',50,750,{align:'center',width:495});

  doc.end();
  return doc;
}
