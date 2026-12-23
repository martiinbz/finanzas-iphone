import { isPrivate } from './privacy';
import React,{useId,useState} from 'react';
import { euro, number } from './privacy';

const colors={income:'var(--green)',expense:'var(--red)',worth:'var(--green)',savings:'var(--green)'};
export function Chart({rows,series,line=false,label,format=euro,selected,onSelect,variant='default'}) {
  const uid=useId();
  const [active,setActive]=useState(null);
  if(!rows.length) return <p className="muted">Sin datos para este periodo.</p>;
  const points=rows.flatMap(row=>series.map(key=>row[key])).filter(Number.isFinite);
  if(!points.length) return <p className="muted">Sin datos para este periodo.</p>;
  const hero=variant==='hero', monthly=variant==='monthly', pace=variant==='pace';
  const minimum=Math.min(line&&!pace?Infinity:0,...points);
  const maximum=Math.max(line?-Infinity:0,...points);
  const spread=maximum-minimum;
  const pad=spread===0?Math.max(Math.abs(maximum)*.005,1):spread*.08;
  const low=line&&!pace?minimum-pad:minimum;
  const magnitude=10**Math.floor(Math.log10(Math.max(100,maximum/3)));
  const paceStep=([1,2,2.5,5,10].find(step=>step*magnitude>=maximum/3)??10)*magnitude;
  const high=pace?Math.max(maximum+pad,paceStep*3):maximum===low?maximum+1:maximum+pad;
  const ticks=[0,1,2,3].map(i=>pace?paceStep*i:low+(high-low)*i/3);
  const start=hero||monthly?3:pace?42:61, right=346, width=right-start;
  const top=8,height=hero?85:monthly?62:119,slot=width/rows.length;
  const extent=top+height+(hero?4:24);
  const y=value=>top+height*(high-value)/(high-low);
  const x=i=>line&&rows.length>1?start+i*width/(rows.length-1):start+(i+.5)*slot;
  const selection=selected??active;
  const selectedRow=rows[selection];
  const tickCount=Math.min(pace?4:6,rows.length);
  const tickIndices=new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(rows.length-1)/Math.max(1,tickCount-1))));
  const primary=series[0];
  const pointIndex=Number.isFinite(selectedRow?.[primary])?selection:rows.findLastIndex(row=>Number.isFinite(row[primary]));
  const zero=y(0);
  const coord=(row,i,key)=>x(i)+','+y(row[key]);
  return <div className={'chart chart-'+variant}>
    <svg viewBox={'0 0 350 '+extent} role="img" aria-labelledby={uid}
      onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();const position=((event.clientX-rect.left)*350/rect.width-start)/width;
        const index=Math.max(0,Math.min(rows.length-1,line?Math.round(position*(rows.length-1)):Math.floor(position*rows.length)));
        setActive(index);onSelect?.(index);}}>
      <title id={uid}>{label}</title>
      {!monthly&&ticks.map(v=><g key={v}>
        <line x1={start} y1={y(v)} x2={right} y2={y(v)} className="gridline"/>
        {!isPrivate()&&!hero&&<text x={start-8} y={y(v)+3} textAnchor="end">{format===euro?number(v/100):number(v)+'%'}</text>}
      </g>)}
      {line?<>
        {hero&&rows.length>1&&<polygon points={rows.map((row,i)=>coord(row,i,series[0])).join(' ')+' '+right+','+(top+height)+' '+start+','+(top+height)} fill="var(--worth-fill)"/>}
        {[...series].reverse().map(key=><polyline key={key} fill="none" stroke={key==='previous'?'var(--muted)':colors[key]??colors.worth}
          strokeWidth={key==='previous'?1.2:hero?2:1.8} strokeDasharray={key==='previous'?'6 4':undefined}
          strokeLinejoin="round" strokeLinecap="round"
          points={rows.flatMap((row,i)=>Number.isFinite(row[key])?[coord(row,i,key)]:[]).join(' ')}/>)}
        {pointIndex>=0&&(hero||pace||rows.length===1||selectedRow)&&<circle cx={x(pointIndex)} cy={y(rows[pointIndex][primary])} r="3.5" fill={colors[primary]??colors.worth}/>}
      </>:
      rows.map((row,i)=>series.map((key,j)=>{
        const value=row[key];
        if(!Number.isFinite(value)||!value)return null;
        const w=Math.min(monthly?29:24,slot*.68/series.length);
        const px=x(i)+(j-(series.length-1)/2)*(w+2)-w/2;
        return <rect key={key+i} x={px} y={Math.min(zero,y(value))} width={w} height={Math.abs(zero-y(value))} rx={Math.min(3,w/2)}
          fill={monthly&&selected!==i?'var(--bar-muted)':value<0?colors.expense:colors[key]} opacity={key==='savings'&&selection!=null&&selection!==i ? .54 : 1}><title>{row.label} · {format(value)}</title></rect>;
      }))}
      {!hero&&rows.map((row,i)=>tickIndices.has(i)?<text key={i} x={x(i)} y={extent-5} textAnchor={line&&i===rows.length-1?'end':'middle'}>{row.label}</text>:null)}
    </svg>
    {(line||series.length>1)&&selectedRow&&<p className="muted chart-value" aria-live="polite">{selectedRow.label} · {series.filter(key=>Number.isFinite(selectedRow[key])).map(key=>format(selectedRow[key])).join(' / ')}</p>}
  </div>;
}
