import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function editableCharge(charge) {
  return ['', 'manual'].includes(charge.source_type || '') && !charge.included_in_initial_payment &&
    ['pending', 'failed'].includes(charge.status) && !charge.allocation_managed &&
    !charge.checkout_creation_token && !charge.stripe_checkout_session_id && !charge.stripe_payment_intent_id &&
    !charge.admin_charge_attempted_at && !charge.payment_receipt_id && !charge.external_toll_receipt_id &&
    !charge.flex_payment_receipt_id && !charge.paid_at && !Number(charge.payment_amount_cents) &&
    !Number(charge.allocated_payment_cents) && !Number(charge.allocated_deposit_cents) && !Number(charge.allocated_waiver_cents);
}

export function AdditionalChargeDialog({ charge, action, onChange, onClose, money }) {
  const dialog = useRef(null);
  const [name, setName] = useState(charge.name);
  const [description, setDescription] = useState(charge.description || '');
  const [amount, setAmount] = useState(Number(charge.amount).toFixed(2));
  const [taxable, setTaxable] = useState(charge.taxable);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editing = action === 'edit';
  const cents = Math.round(Number(amount) * 100);
  useEffect(() => { const node = dialog.current; node.showModal(); return () => node.close(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onChange(charge, action, editing ? { name: name.trim(), description: description.trim(), amount: Number(amount), taxable } : null);
      onClose();
    } catch (err) {
      setError(err.message || 'The charge could not be changed. Refresh and try again.');
      setBusy(false);
    }
  }

  return createPortal(<dialog ref={dialog} className="additional-charge-dialog" aria-labelledby="charge-dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit}>
      <h2 id="charge-dialog-title">{editing ? 'Edit additional charge' : 'Delete additional charge?'}</h2>
      {editing ? <>
        <label>Charge name<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Description (optional)<textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <label>Amount before tax ($)<input required type="number" min=".01" step=".01" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="charge-tax-option"><input type="checkbox" checked={taxable} onChange={e => setTaxable(e.target.checked)} />Apply tax (6.35%)</label>
        <p aria-live="polite">Revised total: {money((cents + (taxable ? Math.round(cents * .0635) : 0)) / 100)}</p>
      </> : <p>{charge.name} · {money(charge.total_amount)} will be removed from this rental.</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <footer><button type="button" className="secondary-btn" autoFocus={!editing} disabled={busy} onClick={onClose}>Cancel</button>
        <button className={editing ? 'primary-btn' : 'reject'} disabled={busy || (editing && !name.trim())}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Delete charge'}</button></footer>
    </form>
  </dialog>, document.body);
}
