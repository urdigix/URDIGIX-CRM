// Inputs have at most two decimal places. Work in paise and basis points.
export function invoiceAmounts(subtotal:number,discountRate:number,taxRate:number){
  const scaled=(n:number,max:number)=>BigInt(Math.round(Math.min(max,Math.max(0,Number.isFinite(n)?n:0))*100));
  const gross=scaled(subtotal,9999999999999.99);
  const percentage=(value:bigint,rate:number)=>(value*scaled(rate,100)+5000n)/10000n;
  const discount=percentage(gross,discountRate);
  const tax=percentage(gross-discount,taxRate);
  return {discount:Number(discount)/100,tax:Number(tax)/100,total:Number(gross-discount+tax)/100};
}
