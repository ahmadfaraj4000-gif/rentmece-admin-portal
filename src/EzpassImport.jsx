import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, Download, ChevronDown, CheckCircle2 } from 'lucide-react';
import { readEzpassCsv } from './lib/ezpassCsv.js';
import { supabase } from './lib/supabase';

function CrossingTable({ rows }) {
  return <div style={{overflowX:'auto'}}><table className="data-table">
    <thead><tr>{['Lane ID','Crossing (Eastern)','Posted','Tag or plate','Exit','Amount','Rental assignment','Result'].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}><td><details><summary>{r.lane || 'Account activity'}</summary><dl>{Object.entries(r.source || {}).map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v || '—'}</dd></React.Fragment>)}</dl></details></td><td>{r.crossing}</td><td>{r.posted}</td><td>{r.tag}</td><td>{r.plaza}</td>
      <td>{r.amount}</td><td>{[r.vehicle,r.customer,r.rental?.slice(0,8)].filter(Boolean).join(' · ') || '—'}</td><td>{r.status}</td></tr>)}</tbody>
  </table></div>;
}

function originalFileData(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error('The file could not be read. Select it again.'));
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

export function EzpassImport({ onImported }) {
  const picker=useRef(null);
  const [file,setFile]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [result,setResult]=useState(null);
  const [page,setPage]=useState(0);
  const [archives,setArchives]=useState([]);
  const [archiveError,setArchiveError]=useState('');
  const [archivePage,setArchivePage]=useState(0);
  const [revision,setRevision]=useState(0);
  const [archiveOpen,setArchiveOpen]=useState(false);

  useEffect(()=>{
    if (!archiveOpen) return;
    let active=true;
    setArchiveError('');
    supabase.rpc('admin_ezpass_documents',{p_page:archivePage}).then(({data,error})=>{
      if(active) {setArchives(data || []);setArchiveError(error?.message || '');}
    });
    return ()=>{active=false;};
  },[archivePage,archiveOpen,revision]);

  async function download(id) {
    setError('');
    try {
      const {data,error}=await supabase.rpc('admin_download_ezpass_document',{p_id:id});
      if(error) throw error;
      const bytes=Uint8Array.from(atob(data.contents),letter=>letter.charCodeAt(0));
      const url=URL.createObjectURL(new Blob([bytes],{type:'text/csv'}));
      const link=document.createElement('a');
      link.href=url;link.download=data.filename;document.body.append(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),10000);
    } catch(err) {setError(err.message || 'Download failed. Try again.');}
  }

  async function importFile() {
    if(!file || busy) return;
    setBusy(true);setError('');
    try {
      if(file.size>8*1024*1024) throw new Error('This CSV exceeds 8 MB. Export a shorter date range.');
      const rows=readEzpassCsv(await file.text());
      const {data,error}=await supabase.rpc('admin_import_ezpass_document',{
        p_filename:file.name,p_base64:await originalFileData(file),p_rows:rows,
      });
      if(error) throw error;
      setResult({...data,filename:file.name});setFile(null);setPage(0);
      setArchivePage(0);setRevision(value=>value+1);
      await onImported();
    } catch(err) {setError(err.message || 'The import failed. Retry with the original CSV.');}
    finally {setBusy(false);}
  }

  const counts=new Map();
  for(const row of result?.rows || []) counts.set(row.status,(counts.get(row.status)||0)+1);
  const added=(result?.rows || []).filter(r=>r.status==='Assigned' || r.status.startsWith('Unassigned:') || r.status==='Possible TollSpot overlap').length;
  return <section className="ez-import" aria-label="E-ZPass import">
    <div className="ez-import-main">
      <span className="ez-import-icon" aria-hidden="true"><FileSpreadsheet size={23}/></span>
      <div className="ez-import-content">
        <h3>Import E-ZPass tolls</h3>
        <p>Choose your original NY transaction CSV. Import checks for duplicates, matches rentals, and sends uncertain crossings to <strong>Needs review</strong>.</p>
        <input hidden ref={picker} type="file" accept=".csv,text/csv" aria-label="E-ZPass transaction CSV" onChange={e=>{
          const selected=e.target.files?.[0];e.target.value='';if(selected){setFile(selected);setResult(null);setError('');}
        }}/>
        {file && <div className="ez-selected"><FileSpreadsheet size={16}/><strong>{file.name}</strong><span>{Math.max(1,Math.ceil(file.size/1024))} KB</span></div>}
        <div className="ez-actions">
          {file ? <><button type="button" className="primary-btn" disabled={busy} onClick={importFile}><Upload size={16}/>{busy?'Checking and importing…':'Import to queue'}</button>
            <button type="button" className="secondary-btn" disabled={busy} onClick={()=>picker.current.click()}>Change file</button></> :
            <button type="button" className="primary-btn" onClick={()=>picker.current.click()}><Upload size={16}/>Choose CSV file</button>}
          <button type="button" className="secondary-btn" aria-expanded={archiveOpen} onClick={()=>setArchiveOpen(v=>!v)}>Uploaded files</button>
        </div>
      </div>
      <details className="ez-export-guide"><summary>How to export <ChevronDown size={15}/></summary>
        <ol><li>Open <a href="https://www.e-zpassny.com/ezpass/dashboard/transactions" target="_blank" rel="noreferrer">E-ZPass NY Transactions</a>.</li><li>Select <strong>Posted Date</strong> and filter a range under 30 days.</li><li>Select <strong>Export → .csv → Download</strong>.</li></ol>
      </details>
    </div>
    {error && <p className="ez-error" role="alert">{error}</p>}
    {result && <div className="ez-import-result" role="status">
      <h4><CheckCircle2 size={18}/>{added ? added+' toll'+(added===1?'':'s')+' added to the queue' : 'No new tolls added'}</h4>
      <p>{[...counts].map(([label,count])=>count+' '+label.toLowerCase()).join(' · ')}</p>
      <button type="button" className="secondary-btn" onClick={()=>download(result.file_id)}><Download size={15}/>Download original CSV</button>
      <details><summary>Review {result.rows.length} source rows</summary><CrossingTable rows={result.rows.slice(page*25,(page+1)*25)}/>
        {result.rows.length>25 && <div className="ez-actions"><button disabled={!page} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page+1}</span><button disabled={(page+1)*25>=result.rows.length} onClick={()=>setPage(v=>v+1)}>Next</button></div>}
      </details>
    </div>}
    {archiveOpen && <div className="ez-archive"><h4>Uploaded files</h4>{archiveError && <p role="alert">{archiveError}</p>}
      {archives.map(doc=><div className="ez-archive-row" key={doc.file_id}><div><strong>{doc.filename}</strong><small>{new Date(doc.uploaded_at).toLocaleString()}</small></div>
        <button type="button" className="secondary-btn" onClick={()=>download(doc.file_id)}><Download size={15}/>Download</button></div>)}
      {!archives.length && !archiveError && <p>No files on this page.</p>}
      {(archivePage>0 || archives.length===20) && <div className="ez-actions"><button disabled={!archivePage} onClick={()=>setArchivePage(v=>v-1)}>Previous</button><button disabled={archives.length<20} onClick={()=>setArchivePage(v=>v+1)}>Next</button></div>}
    </div>}
  </section>;
}
