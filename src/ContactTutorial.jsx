import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen } from 'lucide-react';
import './contact-tutorial.css';

export function ContactTutorial({ userId, announce, children }) {
  const storageKey = 'rentmect.contact-tutorial.v2.' + userId;
  const dialog = useRef(null);
  const [open, setOpen] = useState(() => {
    try { return announce && !localStorage.getItem(storageKey); }
    catch { return announce; }
  });

  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, [open]);

  function dismiss() {
    try { localStorage.setItem(storageKey, 'seen'); } catch { /* Storage may be disabled. */ }
    setOpen(false);
  }

  return <>
    {children(() => setOpen(true))}
    {open && createPortal(
      <dialog ref={dialog} className="contact-tutorial" aria-label="Interactive Contact tutorials"
        onCancel={event => { event.preventDefault(); dismiss(); }}>
        <header><strong>Contact tutorials</strong><button type="button" onClick={dismiss}>Close tutorial</button></header>
        <iframe title="Practice using the Contact form" src={`./contact-practice.html#${encodeURIComponent(userId)}`}/>
      </dialog>, document.body)}
  </>;
}

export function TutorialLink({ onClick }) {
  return <button type="button" className="contact-tutorial-link" onClick={onClick}><BookOpen size={17}/> Tutorials</button>;
}
