import { zipSync, strToU8 } from 'fflate';

export async function reportFile(type:string,revenue:number,counts:{status:string,count:number}[]) {
  const rows:[string,number][]=[['Completed payments (INR)',revenue]];
  for(const {status,count} of counts) {
    if (!/^[a-z_]+$/.test(status)) throw Error('Invalid status');
    rows.push(['Projects '+status,count]);
  }
  if(rows.some(([,n])=>!Number.isFinite(n))) throw Error('Invalid value');
  if(type==='csv') return new Blob(['Metric,Value\r\n'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'});
  if(type==='pdf'){
    const {jsPDF}=await import('jspdf');
    const doc=new jsPDF();
    doc.text('URDIGIX | Business summary',18,20);
    rows.forEach(([label,n],i)=>{doc.text(label,18,38+i*10);doc.text(String(n),145,38+i*10)});
    return doc.output('blob');
  }
  const sheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relationship=(type:string,target:string)=>strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`);
  const xml=rows.map(([key,value])=>`<row><c t="inlineStr"><is><t>${key}</t></is></c><c><v>${value}</v></c></row>`).join('');
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml';
  const bytes=zipSync({
    '[Content_Types].xml':strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/></Types>`),
    '_rels/.rels':relationship('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':strToU8(`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels':relationship('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':strToU8(`<worksheet xmlns="${sheet}"><cols><col min="1" max="2" width="32" customWidth="1"/></cols><sheetData>${xml}</sheetData></worksheet>`)
  });
  return new Blob([new Uint8Array(bytes)],{type:mime+'.sheet'});
}
