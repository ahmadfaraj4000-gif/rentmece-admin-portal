import React, { useEffect, useState } from 'react';
import { readEzpassCsv } from './lib/ezpassCsv.js';
import { supabase } from './lib/supabase';

function CrossingTable({ rows }) {
  return <div style={{overflowX:'auto'}}><table className="data-table">
    <thead><tr>{['Lane ID','Crossing (Eastern)','Posted','Tag or plate','Exit','Amount','Rental assignment','Result'].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}><td><details><summary>{r.lane || 'Account activity'}</summary><dl>{Object.entries(r.source || {}).map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v || '—'}</dd></React.Fragment>)}</dl></details></td><td>{r.crossing}</td><td>{r.posted}</td><td>{r.tag}</td><td>{r.plaza}</td>
      <td>{r.amount}</td><td>{[r.vehicle,r.customer,r.rental?.slice(0,8)].filter(Boolean).join(' · ') || '—'}</td><td>{r.status}</td></tr>)}</tbody>
  </table></div>;
}

export function EzpassImport() {
  const [file,setFile]=useState(null);
  const [source,setSource]=useState([]);
  const [preview,setPreview]=useState([]);
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [historyError,setHistoryError]=useState('');
  const [history,setHistory]=useState([]);
  const [page,setPage]=useState(0);
  const [revision,refresh]=useState(0);
  const [previewPage,setPreviewPage]=useState(0);
  useEffect(()=>{
    let active=true;
    setHistoryError('');
    supabase.rpc('admin_ezpass_history',{p_offset:page*50}).then(({data,error})=>{
      if (!active) return;
      setHistory(data || []);
      if(error) setHistoryError(error.message);
    });
    return ()=>{active=false;};
  },[page,revision]);
  async function process(save) {
    setBusy(true);setError('');
    try {
      if(!save && file.size>8*1024*1024) throw new Error('Export a shorter date range. The file limit is 8 MB.');
      const rows=save ? source : readEzpassCsv(await file.text());
      const {data,error}=await supabase.rpc('admin_ezpass_import',{p_rows:rows,p_save:save});
      if(error) throw error;
      setSource(rows);setPreview(data);setPreviewPage(0);setSaved(save);
      if(save) {setPage(0);refresh(r=>r+1);}
    } catch(err) {setError(err.message || 'Import failed. Try the original CSV again.');}
    finally {setBusy(false);}
  }
  const counts=preview.reduce((acc,r)=>({...acc,[r.status]:(acc[r.status]||0)+1}),{});
  const eligible=preview.filter(r=>r.status==='Assigned' || r.status.startsWith('Unassigned:') || r.status==='Possible TollSpot overlap');
  const total=eligible.reduce((c,r)=>c+Math.round(100*Math.abs(Number(r.amount.replace('$','')))),0);
  return <section className="panel">
    <h3>Import E-ZPass NY tolls</h3>
    <p>In E-ZPass NY, open Transactions, select Posted Date, filter the date range, and export the CSV. Keep each range under 30 days. Upload the original file, including any overlapping dates.</p>
    <p>Preview checks each crossing against TollSpot and rental possession times. Uncertain matches stay unassigned. This import records tolls for reporting without creating customer charges.</p>
    <div className="row-actions"><input type="file" accept=".csv,text/csv" aria-label="E-ZPass transaction CSV" disabled={busy}
      onChange={e=>{setFile(e.target.files[0]);setPreview([]);setSource([]);setError('');setSaved(false);}}/>
      <button className="secondary-btn" disabled={!file || busy} onClick={()=>process(false)}>Preview CSV</button>
      {!!preview.length && !saved && <button className="primary-btn" disabled={busy || !eligible.length} onClick={()=>process(true)}>Import {eligible.length} tolls</button>}
    </div>
    {busy && <p role="status">Checking transactions…</p>}{error && <p role="alert">{error}</p>}
    {!!preview.length && <div aria-live="polite"><h4>{saved?'Import result':'Preview'} · {file?.name}</h4>
      <p>{preview.length} source rows · {eligible.length} {saved?'saved':'to import'} · ${(total/100).toFixed(2)}</p>
      <p>{Object.entries(counts).map(([k,v])=>k+' ('+v+')').join(' · ')}</p>
      <CrossingTable rows={preview.slice(previewPage*25,(previewPage+1)*25)}/>
      {preview.length>25 && <div className="row-actions"><button disabled={!previewPage} onClick={()=>setPreviewPage(p=>p-1)}>Previous rows</button>
        <span>Page {previewPage+1} of {Math.ceil(preview.length/25)}</span><button disabled={(previewPage+1)*25>=preview.length} onClick={()=>setPreviewPage(p=>p+1)}>Next rows</button></div>}
    </div>}
    <details><summary>Imported E-ZPass tolls</summary>
      <p>When TollSpot reports the same crossing, the imported row shows its overlap status here. Use the TollSpot queue for billing.</p>
      {historyError ? <p role="alert">{historyError}</p> : history.length ? <CrossingTable rows={history}/> : <p>No imported tolls on this page.</p>}
      {(page>0 || history.length===50) && <div className="row-actions"><button disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous 50</button>
        <button disabled={history.length<50} onClick={()=>setPage(p=>p+1)}>Next 50</button></div>}
    </details>
  </section>;
}
