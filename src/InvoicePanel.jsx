import React, { useEffect, useRef, useState } from 'react';

import { Check, Download, ExternalLink, LoaderCircle, Mail, Printer } from 'lucide-react';

export function InvoiceFile({ attachment, primaryAction }) {
  const [url,setUrl] = useState('');
  const frame = useRef(null);
  useEffect(() => {
    const bytes = Uint8Array.from(atob(attachment.content), c => c.charCodeAt(0));
    const objectUrl = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  },[attachment]);
  if (!url) return null;
  return <section className="document-invoice-preview">
    <div className="document-actions" role="group" aria-label="Invoice actions">{primaryAction}<a href={url} download={attachment.filename}><Download size={15}/>Download PDF</a>
      <button type="button" onClick={() => { try { frame.current.contentWindow.focus(); frame.current.contentWindow.print(); } catch { window.open(url,'_blank','noopener'); } }}><Printer size={15}/>Print</button>
      <a href={url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Open PDF</a></div>
    <iframe title="Invoice PDF preview" ref={frame} src={url}/>
  </section>;
}

export default function InvoicePanel({client,rental,templateId,onBusy}) {
  const [preview,setPreview] = useState(null);
  const [refresh,setRefresh] = useState(0);
  const [error,setError] = useState('');
  const [sent,setSent] = useState('');
  const [sending,setSending] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    setPreview(null); setError(''); setSent('');
    (async () => {
      const {data,error} = await client.functions.invoke('send-emails/balance-preview',{body:{rentalId:rental.id,includeInvoice:true,documentOnly:true}});
      if (error || !data?.attachment) throw Error(await error?.context?.json?.().then(v=>v.error).catch(()=>null) || error?.message || 'Invoice preview unavailable.');
      if (active) setPreview(data);
    })().catch(e=>{if(active) setError(e.message);});
    return () => {active=false;};
  },[client,rental.id,refresh]);
  async function send() {
    if (lock.current) return;
    lock.current=true;setSending(true);onBusy(true);setError('');
    try {
      const {data,error} = await client.functions.invoke('send-emails/customer',{body:{customerId:rental.user_id,
        emailTemplateId:templateId,rentalId:rental.id,invoiceRevision:preview.revision}});
      if (error || !data?.sent) {
        if (error?.context?.status === 409) setPreview(null);
        throw Error(await error?.context?.json?.().then(v=>v.error).catch(()=>null) || error?.message || 'Invoice email could not be confirmed.');
      }
      setSent('Invoice emailed to '+preview.statement.recipient+'.');
    } catch(e) {setError(e.message);} finally {lock.current=false;setSending(false);onBusy(false);}
  }
  return <section aria-label="Invoices">
    {!preview && !error && <div className="invoice-loading" role="status"><LoaderCircle size={24} aria-hidden="true"/>Preparing invoice…</div>}
    {preview && <>
      <div className="invoice-recipient"><span>Recipient</span><strong>{preview.statement.recipient || 'Email address unavailable'}</strong></div>
      <InvoiceFile attachment={preview.attachment} primaryAction={
        <button className="approve invoice-send" type="button" disabled={!templateId || !preview.statement.recipient || sending || Boolean(sent)} onClick={send}>
          {sent ? <Check size={16}/> : <Mail size={16}/>} {sending ? 'Sending…' : sent ? 'Invoice sent' : 'Email invoice'}
        </button>
      }/>
    </>}
    {error && <p role="alert">{error} <button type="button" onClick={()=>setRefresh(n=>n+1)}>Refresh invoice</button></p>}
    {sent && <p role="status">{sent}</p>}
  </section>;
}
