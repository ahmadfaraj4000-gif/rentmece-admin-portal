import { useEffect, useState } from 'react';

// Supabase retains last_sign_in_at across refreshes and rotates it on a new sign-in.
export function useDocumentsNotice(client, session, isAdmin) {
  const [visible,setVisible] = useState(false);
  const id=session?.user?.id, login=session?.user?.last_sign_in_at;
  const key='rentmect:documents-invoices-v1:'+id;
  useEffect(()=>{
    setVisible(false);
    if (!id || !login || !isAdmin) return;
    let saved;
    try { saved=JSON.parse(localStorage.getItem(key)||'null'); } catch {}
    const remote=session.user.user_metadata?.documents_invoice_logins;
    const logins=[...new Set([...(Array.isArray(remote)?remote:[]),...(saved?.logins||[])])].sort().slice(0,3);
    if (!logins.includes(login) && logins.length < 3) logins.push(login);
    const dismissed=saved?.dismissed===login;
    setVisible(logins.includes(login) && !dismissed);
    try {localStorage.setItem(key,JSON.stringify({logins,dismissed:saved?.dismissed}));} catch {}
    if (JSON.stringify(remote)!==JSON.stringify(logins)) {
      client.auth.updateUser({data:{documents_invoice_logins:logins}}).catch(()=>{});
    }
  },[client,id,login,isAdmin]);
  function dismiss() {
    setVisible(false);
    try {const saved=JSON.parse(localStorage.getItem(key)||'{}');localStorage.setItem(key,JSON.stringify({...saved,dismissed:login}));} catch {}
  }
  return visible ? dismiss : null;
}
