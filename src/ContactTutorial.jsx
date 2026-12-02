import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, Mail, MessageCircle, Phone, UserPlus } from 'lucide-react';
import './contact-tutorial.css';

const steps = [
  {
    icon: Mail, title: 'Email a customer',
    items: [
      ['Open Contact', 'In Rentals, open the customer’s rental card and choose Contact. Select Email and check the address shown.'],
      ['Choose a template', 'Select Send invoice for a branded email with a PDF invoice. Select Custom email to write your own update in Message body.'],
      ['Review and send', 'Check Related rental and the email preview. The template adds the logo, greeting and rental details. Choose Send email when ready.'],
    ],
  },
  {
    icon: MessageCircle, title: 'Send a custom text',
    items: [
      ['Check the mobile number', 'In Contact, select Text. A green “Ready to send by Twilio” status means the number is verified and has rental-text consent.'],
      ['Write the update', 'Choose Custom text, select the related rental and type your message. The template adds the greeting, rental details and opt-out instructions.'],
      ['Check the preview', 'Review the recipient and the full text, then choose Send text. If the number isn’t ready, follow the consent steps next.'],
    ],
  },
  {
    icon: Phone, title: 'Get consent on an existing rental',
    items: [
      ['Ask the customer', 'Under Contact → Text, open Confirm phone number or Record customer consent. Confirm the number and read the SMS disclosure to the customer.'],
      ['Record their answer', 'If they agree, check “Customer agreed to receive rental texts” and select Confirm number and record consent. If they decline, leave the box clear and use email.'],
      ['Respect an opt-out', 'If they previously replied STOP and want to resume, ask them to reply START to the business number and opt in through the client portal.'],
    ],
  },
  {
    icon: UserPlus, title: 'Set up texting for a new booking',
    items: [
      ['When staff book', 'In New Booking, enter or confirm the mobile number. Open SMS consent disclosure and ask the customer if they agree to rental texts.'],
      ['Save their choice', 'Check the consent box only if they agree, then create the booking. The staff-entered number is verified when the booking is saved.'],
      ['When customers book online', 'Customers verify their own mobile number with the Twilio code and choose whether to receive rental texts. You can check their status in Contact → Text.'],
    ],
  },
];

export function ContactTutorial({ userId, announce, children }) {
  const storageKey = 'rentmect.contact-tutorial.v1.' + userId;
  const dialog = useRef(null);
  const heading = useRef(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(() => {
    try { return announce && !localStorage.getItem(storageKey); }
    catch { return announce; }
  });

  useEffect(() => {
    const node = dialog.current;
    if (!open) return;
    node.showModal();
    return () => node.close();
  }, [open]);

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open, page]);

  function dismiss() {
    try { localStorage.setItem(storageKey, 'seen'); } catch { /* Storage may be disabled. */ }
    setOpen(false);
  }

  const { icon: Icon, title, items } = steps[page];
  const last = page === steps.length - 1;
  return <>
    {children(() => { setPage(0); setOpen(true); })}
    {createPortal(<dialog className="contact-tutorial" ref={dialog} aria-labelledby="tutorial-step-title" onCancel={event => { event.preventDefault(); dismiss(); }}>
      <div className="tutorial-content">
        <div className="tutorial-meta"><span>What’s new</span><span>Contact · {page + 1} of {steps.length}</span></div>
        <div className="tutorial-progress" aria-hidden="true">{steps.map((s, i) => <i key={s.title} className={i <= page ? 'filled' : ''}/>)}</div>
        <div className="tutorial-title"><Icon aria-hidden="true" size={24}/><h2 ref={heading} tabIndex={-1} id="tutorial-step-title">{title}</h2></div>
        <ol>{items.map(([label, detail]) => <li key={label}><strong>{label}</strong><p>{detail}</p></li>)}</ol>
      </div>
      <footer className="tutorial-footer">
        <button type="button" onClick={dismiss}>Skip tour</button>
        <div>{page > 0 && <button type="button" onClick={() => setPage(page - 1)}><ArrowLeft size={16}/> Back</button>}
          <button type="button" className="tutorial-next" onClick={last ? dismiss : () => setPage(page + 1)}>{last ? 'Done' : 'Next'}{last ? <Check size={16}/> : <ArrowRight size={16}/>}</button>
        </div>
      </footer>
    </dialog>, document.body)}
  </>;
}

export function TutorialLink({ onClick }) {
  return <button type="button" className="contact-tutorial-link" onClick={onClick}><BookOpen size={17}/> Tutorials</button>;
}
