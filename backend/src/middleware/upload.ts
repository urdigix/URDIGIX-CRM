import {randomUUID} from 'node:crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const uploadDir = process.env.UPLOAD_DIR || './uploads';

// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = randomUUID();
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = ['.pdf', '.docx', '.xlsx', '.png', '.jpg', '.jpeg', '.txt', '.csv'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, DOCX, XLSX, images, text, and CSV are allowed.'));
    }
  },
});

// Check signatures independently of the browser-supplied Content-Type.
export async function fileType(file:Express.Multer.File) {
  const bytes=await fs.promises.readFile(file.path);
  if(!bytes.length) return null;
  const ext=path.extname(file.originalname).toLowerCase();
  const starts=(hex:string)=>bytes.subarray(0,hex.length/2).equals(Buffer.from(hex,'hex'));
  if(ext==='.pdf' && starts('255044462d') && bytes.subarray(-1024).includes('%%EOF')) return 'application/pdf';
  if(ext==='.png' && starts('89504e470d0a1a0a') && bytes.subarray(-16).includes('IEND')) return 'image/png';
  if(['.jpg','.jpeg'].includes(ext) && starts('ffd8ff') && bytes.readUInt16BE(bytes.length-2)===0xffd9) return 'image/jpeg';
  if(['.txt','.csv'].includes(ext) && !bytes.includes(0)){
    try { new TextDecoder('utf8',{fatal:true}).decode(bytes); } catch {return null;}
    return ext==='.txt'?'text/plain':'text/csv';
  }
  if(starts('504b0304') && bytes.includes('[Content_Types].xml') && !bytes.includes('vbaProject.bin')){
    if(ext==='.docx' && bytes.includes('word/document.xml')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if(ext==='.xlsx' && bytes.includes('xl/workbook.xml')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return null;
}
