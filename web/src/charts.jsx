import React,{useId,useState} from 'react';
import {euro,number} from './core';

const colors={income:'#359571',expense:'#ed6570',worth:'#359571',savings:'#359571'};
export function Chart({rows,series,line=false,label,format=euro,selected,onSelect}) {
  const uid=useId();
  const [active,setActive]=useState(null);
  if(!rows.length) return <p className="muted">Sin datos para este periodo.</p>;
  const points=rows.flatMap(row=>series.map(key=>row[key])).filter(Number.isFinite);
  if(!points.length) return <p className="muted">Sin datos para este periodo.</p>;
  const minimum=Math.min(line?Infinity:0,...points);
  const maximum=Math.max(line?-Infinity:0,...points);
  const spread=maximum-minimum;
  const pad=spread===0?Math.max(Math.abs(maximum)*.005,1):spread*.08;
  const low=line?minimum-pad:minimum;
  const high=maximum===low?maximum+1:maximum+pad;
  const start=62,width=279,top=11,height=112,slot=width/rows.length;
  const y=value=>top+height*(high-value)/(high-low);
  const x=i=>start+(i+.5)*slot;
  const selection=selected??active;
  const selectedRow=rows[selection];
  const tickStep=Math.ceil(rows.length/6);
  const zero=y(0);
  return <div className="chart">
    <svg viewBox="0 0 350 153" role="img" aria-labelledby={uid}
      onPointerDown={event=>{const rect=event.currentTarget.getBoundingClientRect();const location=(event.clientX-rect.left)*350/rect.width;const index=Math.max(0,Math.min(rows.length-1,Math.floor((location-start)/slot)));setActive(index);onSelect?.(index);}}>
      <title id={uid}>{label}</title>
      {[0,1,2,3].map(i=>{const v=low+(high-low)*i/3;return <g key={i}><line x1={start} y1={y(v)} x2="341" y2={y(v)} className="gridline"/><text x="56" y={y(v)+3} textAnchor="end">{format===euro?number(v/100):number(v)+'%'}</text></g>;})}
      {line?<>
        {[...series].reverse().map(key=><polyline key={key} fill="none" stroke={key==='previous'?'#94a59e':colors[key]??colors.worth}
          strokeWidth={key==='previous'?1.5:2.5} strokeDasharray={key==='previous'?'5 4':undefined}
          points={rows.flatMap((row,i)=>Number.isFinite(row[key])?[x(i)+','+y(row[key])]:[]).join(' ')}/>)}
        {(rows.length===1||selectedRow)&&<circle cx={x(selection??0)} cy={y((selectedRow??rows[0])[series[0]])} r="4" fill={colors[series[0]]??colors.worth}/>}
      </>:
      rows.map((row,i)=>series.map((key,j)=>{
        const value=row[key];
        if(!Number.isFinite(value)||!value)return null;
        const w=Math.min(24,slot*.68/series.length);
        const px=x(i)+(j-(series.length-1)/2)*(w+2)-w/2;
        return <rect key={key+i} x={px} y={Math.min(zero,y(value))} width={w} height={Math.abs(zero-y(value))} rx={Math.min(3,w/2)}
          fill={value<0?colors.expense:colors[key]} opacity={selected===undefined||selected===i?1:.48}><title>{row.label} · {format(value)}</title></rect>;
      }))}
      {rows.map((row,i)=>i%tickStep===0||((rows.length-1-i)>0&&rows.length<7)?<text key={i} x={x(i)} y="144" textAnchor="middle">{row.label}</text>:null)}
    </svg>
    {(line||series.length>1)&&selectedRow&&<p className="muted chart-value" aria-live="polite">{selectedRow.label} · {series.filter(key=>Number.isFinite(selectedRow[key])).map(key=>format(selectedRow[key])).join(' / ')}</p>}
  </div>;
}
