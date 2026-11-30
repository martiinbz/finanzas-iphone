import Papa from 'papaparse';
import {Temporal} from '@js-temporal/polyfill';
import {money,day,normalize} from './core.js';

export const heading=value=>String(value).normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/[_\s]+/g,' ');
const aliases={
  date:['fecha','fecha operacion','fecha de operacion','fecha valor','date','booking date'],
  concept:['concepto','descripcion','detalle','description','concept','payee'],
  amount:['importe','importe eur','cantidad','monto','amount'],
  type:['tipo','type'],
  category:['categoria','category'],
  account:['cuenta','account']
};
function readDate(raw) {
  const value=String(raw).trim();
  const local=/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(value);
  const date=local?local[3]+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0'):value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Fecha inválida.');
  return Temporal.PlainDate.from(date).toString();
}
export function parseCSV(text) {
  const result=Papa.parse(text.replace(/^\ufeff/,''),{skipEmptyLines:'greedy'});
  if(result.errors.some(e=>e.type==='Quotes'))throw Error('El archivo contiene comillas sin cerrar.');
  const [header,...lines]=result.data;
  if(!header || !lines.length || lines.length>5000)throw Error('El CSV debe tener entre 1 y 5.000 filas de datos.');
  const names=header.map(heading);
  const column=Object.fromEntries(Object.entries(aliases).map(([key,values])=>[key,names.findIndex(name=>values.includes(name))]));
  if(['date','concept','amount'].some(key=>column[key]<0))throw Error('El CSV debe incluir las columnas Fecha, Concepto e Importe.');
  return lines.map((row,index)=>{
    const at=key=>String(row[column[key]]??'').trim();
    try {
      if(row.length!==header.length)throw Error('El número de columnas no coincide con el encabezado.');
      const type=heading(at('type'));
      if(type && !['gasto','ingreso','expense','income'].includes(type))throw Error('Tipo no importable como ingreso o gasto.');
      const amount=money(at('amount'),true), concept=at('concept');
      if(!concept || concept.length>300 || amount===0)throw Error('Falta un concepto o un importe distinto de cero.');
      const kind=type?(['gasto','expense'].includes(type)?'expense':'income'):(amount<0?'expense':'income');
      return {key:index,kind,concept,amount:Math.abs(amount),date:readDate(at('date')),categoryName:at('category'),
        sourceAccount:at('account')};
    } catch(error) {
      return {key:index,error:error.message};
    }
  });
}
export const importKey=(row,accountID)=>JSON.stringify([normalize(accountID),row.date,row.kind,row.amount,heading(row.concept)]);
export function existingCounts(ledger,accountID) {
  const counts=new Map();
  for(const entry of ledger.entries) {
    if(normalize(entry.accountID)!==normalize(accountID) || !['expense','income'].includes(entry.kind))continue;
    const key=importKey({...entry,date:day(entry.date,ledger).toString()},accountID);
    counts.set(key,(counts.get(key)??0)+1);
  }
  return counts;
}
