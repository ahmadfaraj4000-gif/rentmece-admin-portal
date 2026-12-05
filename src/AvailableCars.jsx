import React, { useEffect, useRef, useState } from 'react';
import { Car } from 'lucide-react';
import { rentalDayShortcut } from './rentalBillingTime';
import './available-cars.css';

const PAGE_SIZE = 6;

async function readPage(client, trip, filter, afterId, signal) {
  let query = client.rpc('get_admin_calendar_fleet_availability', {
    p_pickup_date: trip.pickupDate, p_pickup_time: trip.pickupTime,
    p_return_date: trip.returnDate, p_return_time: trip.returnTime,
  });
  if (filter !== 'all') query = query.eq('available', filter === 'available');
  if (afterId) query = query.gt('vehicle_id', afterId);
  const { data, error } = await query.order('vehicle_id').limit(PAGE_SIZE).abortSignal(signal);
  if (error) throw error;
  const matches = data;
  if (!matches.length) return { cars: [], more: false };

  const details = await client.from('vehicles')
    .select('id,name,plate_number,daily_rate,vehicle_type,photo:image_urls->>0')
    .in('id', matches.map(row => row.vehicle_id)).abortSignal(signal);
  if (details.error) throw details.error;
  const byId = new Map(details.data.map(car => [car.id, car]));
  const cars = matches.map(row => {
    const car = byId.get(row.vehicle_id);
    if (!car) throw new Error('The fleet changed. Refresh the results.');
    return { ...car, ...row };
  });
  return { cars, more: data.length === PAGE_SIZE };
}

export default function AvailableCars({ client, refreshKey, policy, getWindow, dateInput, formatTime, timeOptions, getImage, onBook }) {
  const [mode, setMode] = useState('scheduled');
  const [anchor, setAnchor] = useState(Date.now);
  const [customTrip, setCustomTrip] = useState(null);
  const minimumDays = Number(policy.minimum_rental_days || 1);
  const notice = Number(policy.advance_notice_minutes || 0);
  function tripStartingAt(time) {
    const pickup = new Date(time);
    return { pickupDate: dateInput(pickup), pickupTime: formatTime(pickup),
      ...rentalDayShortcut(pickup, minimumDays) };
  }
  const delay = mode === 'now' ? 0 : Math.max(120, notice);
  const pickupTime = (Math.floor(anchor / 60000) + delay + (mode === 'now' ? 0 : 1)) * 60000;
  const trip = React.useMemo(() => customTrip || tripStartingAt(pickupTime),
    [customTrip, pickupTime, minimumDays, dateInput, formatTime]);
  const [filter, setFilter] = useState('available');
  const [revision, setRevision] = useState(0);
  const bookingWindow = mode === 'now' ? { valid: true }
    : getWindow(trip, { ...policy, advance_notice_minutes: Math.max(120, notice) });
  const key = JSON.stringify([trip, filter, revision, refreshKey]);

  function updateTrip(field, value) {
    setMode('scheduled');
    setCustomTrip({ ...trip, [field]: value });
  }
  function chooseMode(next) {
    setAnchor(Date.now());
    setCustomTrip(null);
    setMode(next);
    setFilter('available');
    setRevision(r => r + 1);
  }
  function bookSelected(id, selectedTrip) {
    // Immediate availability is measured from this minute. The booking form
    // requires a future pickup and still enforces the configured notice.
    const earliestPickup = (Math.floor(Date.now() / 60000) + notice + 1) * 60000;
    onBook(id, mode === 'now' ? tripStartingAt(earliestPickup) : selectedTrip);
  }
  return <section className="available-cars">
    <div className="ac-controls">
      <div className="ac-heading"><h2>Rental window</h2><span>Eastern time</span></div>
      <div className="ac-fields">
        {['pickup', 'return'].map(side => <React.Fragment key={side}>
          <label>{side === 'pickup' ? 'Pickup date' : 'Return date'}<input type="date" value={trip[side + 'Date']} onChange={e => updateTrip(side + 'Date', e.target.value)} /></label>
          <label>{side === 'pickup' ? 'Pickup time' : 'Return time'}<select value={trip[side + 'Time']} onChange={e => updateTrip(side + 'Time', e.target.value)}>{timeOptions(trip[side + 'Time']).map(time => <option key={time}>{time}</option>)}</select></label>
        </React.Fragment>)}
      </div>
      <div className="ac-actions">
        <label>Show <select value={filter} onChange={e => { setFilter(e.target.value); }}>
          <option value="available">Available cars</option><option value="all">All cars</option><option value="unavailable">Unavailable cars</option>
        </select></label>
        <button className="secondary-btn" aria-pressed={mode === 'now'} onClick={() => chooseMode('now')}>Available Now</button>
        <button className="secondary-btn" aria-pressed={mode === 'scheduled'} onClick={() => chooseMode('scheduled')}>Available Cars</button>
      </div>
    </div>
    {!bookingWindow.valid ? <p role="status">{bookingWindow.error}</p> : (
      <FleetResults key={key} client={client} trip={trip} filter={filter} getImage={getImage} onBook={bookSelected} />
    )}
  </section>;
}

function FleetResults({ client, trip, filter, getImage, onBook }) {
  const [cars, setCars] = useState([]);
  const [request, setRequest] = useState({ afterId: null });
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const nextButton = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    readPage(client, trip, filter, request.afterId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setCars(previous => [...previous, ...result.cars]);
      setStatus(result.more ? 'ready' : 'done');
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason.message || 'Availability could not be checked.');
      setStatus('error');
    });
    return () => controller.abort();
  }, [client, trip, filter, request]);

  function loadMore() {
    setStatus('loading');
    setRequest({ afterId: cars.at(-1)?.id || null });
  }

  useEffect(() => {
    if (status !== 'ready') return;
    // Wait for a scroll even when the first six cards fit on a tall screen.
    function onScroll() {
      const rect = nextButton.current?.getBoundingClientRect();
      if (rect && rect.top <= window.innerHeight + 100 && rect.bottom >= 0) loadMore();
    }
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [status, cars]);

  return <>
    <div className="ac-grid">{cars.map(car => {
      const image = car.photo || getImage(car);
      return <article className="ac-card" key={car.id}>
        <div className="ac-photo">{image ? <img src={image} alt={car.name} loading="lazy" /> : <Car aria-label="Photo unavailable" />}</div>
        <div className="ac-info"><div className="ac-title">
          <h3>{car.name}</h3><span className={'ac-status' + (car.available ? ' open' : '')}><span>{car.available ? 'Available' : 'Unavailable'}</span></span>
          </div><p>{[car.vehicle_type, car.plate_number && 'Plate ' + car.plate_number].filter(Boolean).join(' · ')}</p>
          {!car.available && <p>{car.reason}</p>}
          <div className="ac-book"><strong>${Number(car.daily_rate).toFixed(2)} <small>/ day</small></strong>
            {car.available && <button className="primary-btn" onClick={() => onBook(car.id, trip)}>Book Now</button>}
          </div>
        </div>
      </article>;
    })}</div>
    {status === 'done' && !cars.length && <p role="status">No cars match this rental window and filter.</p>}
    {status === 'loading' && <p role="status">{cars.length ? 'Loading more cars…' : 'Checking availability…'}</p>}
    {status === 'error' && <p role="alert">{error} <button onClick={loadMore}>Retry</button></p>}
    {status === 'ready' && <button ref={nextButton} className="ac-more secondary-btn" onClick={loadMore}>Load more cars</button>}
  </>;
}
