import React,{useRef,useState} from 'react';
import {day,instant,normalize} from './core';
import { euro } from './privacy';
import {parseCSV,heading,existingCounts,importKey} from './csvImport';

export function CSVReview({ledger,commit,close}) {
  const accounts=ledger.accounts.filter(a=>!a.isArchived);
  const [account,setAccount]=useState(accounts[0]?.id??'');
  const [rows,setRows]=useState([]);
  const [choices,setChoices]=useState({});
  const [selected,setSelected]=useState({});
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const file=useRef(null);
  const target=accounts.find(a=>a.id===account);
  const opening=target?day(target.openingDate,ledger).toString():'';
  const ledgerCounts=existingCounts(ledger,account), seen=new Map();
  const preview=rows.map(row=>{
    if(row.error)return row;
    if(!target)return {...row,error:'Selecciona una cuenta de destino.'};
    if(row.date<opening)return {...row,error:'El movimiento es anterior a la apertura de la cuenta.'};
    if(row.sourceAccount && heading(row.sourceAccount)!==heading(target.name))return {...row,error:'La fila pertenece a otra cuenta según el archivo.'};
    const key=importKey(row,account);
    const occurrence=(seen.get(key)??0)+1;
    seen.set(key,occurrence);
    const duplicate=occurrence<=(ledgerCounts.get(key)??0)||occurrence>1;
    const categories=ledger.categories.filter(c=>c.kind===row.kind);
    const matches=categories.filter(c=>heading(c.name)===heading(row.categoryName));
    const category=choices[row.key]??(matches.length===1?matches[0].id:'');
    return {...row,keyValue:key,duplicate,category,categories,include:selected[row.key]??!duplicate};
  });
  const importing=preview.filter(row=>!row.error&&row.include);
  async function choose(event) {
    const input=event.target.files[0];event.target.value='';
    if(!input)return;
    try {
      if(input.size>5_000_000)throw Error('El CSV supera el límite de 5 MB.');
      setRows(parseCSV(await input.text()));setChoices({});setSelected({});setNotice('');
    } catch(error) {setRows([]);setNotice(error.message);}
  }
  async function save() {
    setBusy(true);setNotice('');
    try{
      await commit(book=>{
        const fresh=existingCounts(book.ledger,account);
        for(const row of importing){
          if(!row.duplicate&&(fresh.get(row.keyValue)??0)>(ledgerCounts.get(row.keyValue)??0)){
            throw Error('El libro cambió. Revisa los posibles duplicados antes de importar.');
          }
          book.ledger.entries.push({id:crypto.randomUUID(),kind:row.kind,amount:row.amount,concept:row.concept,
            categoryID:row.category,accountID:account,date:instant(row.date,book.ledger),note:''});
        }
      });
      close();
    }catch(error){setNotice(error.message);}
    finally{setBusy(false);}
  }
  return <>
    <p>Revisa cada fila antes de añadirla. Usa Fecha, Concepto e Importe con signo. Puedes incluir una columna Categoría.</p>
    {!accounts.length?<p>Crea una cuenta activa antes de importar.</p>:<>
      <label>Cuenta de destino<select value={account} onChange={e=>{setAccount(e.target.value);setSelected({});}}>
        {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      <input hidden ref={file} type="file" accept=".csv,text/csv,text/plain" onChange={choose}/>
      <button className="primary" onClick={()=>file.current.click()}>Elegir archivo CSV</button>
    </>}
    {notice&&<p role="alert" className="error">{notice}</p>}
    {rows.length>0&&<>
      <p role="status">{importing.length} de {rows.length} filas seleccionadas</p>
      {preview.map(row=>row.error?<p className="muted caption" key={row.key}>Fila {row.key+2} · {row.error}</p>:
        <div className="card" key={row.key}>
          <label className="inline"><input className="include-csv" type="checkbox" checked={row.include} onChange={e=>setSelected({...selected,[row.key]:e.target.checked})}/> {row.concept} · {euro(row.amount)}</label>
          <small>{row.date} · {row.kind==='expense'?'Gasto':'Ingreso'}{row.duplicate?' · Posible duplicado':''}</small>
          {row.include&&<select aria-label={'Categoría para '+row.concept} value={row.category} onChange={e=>setChoices({...choices,[row.key]:e.target.value})}>
            <option value="">Selecciona una categoría</option>{row.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>}
        </div>)}
      <button className="primary" disabled={busy||!importing.length||importing.some(row=>!row.category)} onClick={save}>Importar {importing.length} movimientos</button>
    </>}
  </>;
}
