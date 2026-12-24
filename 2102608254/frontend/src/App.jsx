import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, ArrowLeft, ArrowRight, CalendarDays, CheckCircle2,
  CircleHelp, LoaderCircle, LockKeyhole, Search, Ticket, UsersRound, X,
} from "lucide-react";
import { api } from "./api.js";

const navItems = [
  { id: "events", label: "Explore events", Icon: CalendarDays },
  { id: "tickets", label: "My registrations", Icon: Ticket },
  { id: "organizer", label: "Organizer", Icon: UsersRound },
];

function formatDate(value) {
  if (!value) return "Date to be announced";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function ErrorMessage({ children }) {
  if (!children) return null;
  return <div className="notice notice-error"><AlertCircle size={18} /><span>{children}</span></div>;
}

function Loading({ children = "Loading…" }) {
  return <div className="loading"><LoaderCircle className="spin" size={20} />{children}</div>;
}

function eventIsFull(event) {
  const capacity = Number(event.capacity);
  return event.capacity != null && Number.isFinite(capacity) && Number(event.participant_count ?? 0) >= capacity;
}

export default function App() {
  const [page, setPage] = useState("events");
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventError, setEventError] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [demoApiError, setDemoApiError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [registrations, setRegistrations] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [privateLoading, setPrivateLoading] = useState(false);
  const [privateError, setPrivateError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [savingRegistration, setSavingRegistration] = useState(false);
  const [organizerEventId, setOrganizerEventId] = useState("");
  const [showTokenPanel, setShowTokenPanel] = useState(false);
  const [token, setToken] = useState("");
  const [hasToken, setHasToken] = useState(api.hasAccessToken());
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setEventsLoading(true);
    api.getEvents()
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data)) throw new Error("Events API returned an invalid response");
        if (data.length === 0) throw new Error("No published events were returned by the API");
        setEvents(data);
        setDemoMode(false);
        setDemoApiError("");
        setEventError("");
        setOrganizerEventId((current) => current || data[0]?.id || "");
      })
      .catch((error) => {
        if (!active) return;
        try {
          const sampleEvents = api.getDemoEvents();
          setEvents(sampleEvents);
          setDemoMode(true);
          setDemoApiError(error.message);
          setEventError("");
          setOrganizerEventId((current) => current || sampleEvents[0]?.id || "");
        } catch (demoError) {
          setEventError(`Could not load events or local demo data: ${demoError.message}`);
        }
      })
      .finally(() => { if (active) setEventsLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (page !== "detail" || !selectedEventId) return;
    if (demoMode) {
      setSelectedEvent(events.find((event) => event.id === selectedEventId) || null);
      setDetailLoading(false);
      return;
    }
    let active = true;
    setDetailLoading(true);
    api.getEvent(selectedEventId)
      .then((event) => { if (active) { setSelectedEvent(event); setEventError(""); } })
      .catch((error) => { if (active) setEventError(error.message); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [page, selectedEventId, demoMode, events]);

  useEffect(() => {
    if (page !== "tickets" && page !== "organizer") return;
    let active = true;
    setPrivateLoading(true);
    setPrivateError("");
    const load = demoMode
      ? Promise.resolve(page === "tickets"
        ? api.getDemoRegistrations()
        : (organizerEventId ? api.getDemoEventRegistrations(organizerEventId) : []))
      : page === "tickets"
        ? api.getMyRegistrations()
        : (organizerEventId ? api.getEventRegistrations(organizerEventId) : Promise.resolve([]));
    load.then((data) => {
      if (!active) return;
      if (page === "tickets") setRegistrations(data);
      else setAttendees(data);
    }).catch((error) => { if (active) setPrivateError(error.message); })
      .finally(() => { if (active) setPrivateLoading(false); });
    return () => { active = false; };
  }, [page, organizerEventId, refresh, hasToken, demoMode]);

  const filteredEvents = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return events;
    return events.filter((event) => (event.title || "").toLowerCase().includes(term));
  }, [events, search]);

  function openEvent(event) {
    setSelectedEventId(event.id);
    setSelectedEvent(event);
    setEventError("");
    setPage("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function registerForEvent() {
    if (!selectedEventId) return;
    setSavingRegistration(true);
    setNotice("");
    try {
      if (demoMode) {
        api.createDemoRegistration(selectedEventId);
        const updatedEvents = api.getDemoEvents();
        const updatedEvent = updatedEvents.find((event) => event.id === selectedEventId);
        setEvents(updatedEvents);
        setSelectedEvent(updatedEvent);
        setNotice("You’re registered. The participant count is updated in this browser’s demo data.");
      } else {
        await api.createRegistration(selectedEventId);
        const updatedEvent = {
          ...currentEvent,
          participant_count: Number(currentEvent?.participant_count || 0) + 1,
        };
        setSelectedEvent(updatedEvent);
        setEvents((current) => current.map((event) => event.id === selectedEventId ? updatedEvent : event));
        setNotice("You’re registered for this event.");
      }
      setNoticeError(false);
      setRefresh((value) => value + 1);
    } catch (error) {
      setNotice(error.message);
      setNoticeError(true);
    } finally {
      setSavingRegistration(false);
    }
  }

  function saveToken(event) {
    event.preventDefault();
    api.setAccessToken(token);
    setHasToken(Boolean(token.trim()));
    setToken("");
    setShowTokenPanel(false);
    setPrivateError("");
    setNotice(Boolean(token.trim()) ? "Access token saved in this browser." : "Access token removed.");
    setNoticeError(false);
    setRefresh((value) => value + 1);
  }

  function navigate(nextPage) {
    setPage(nextPage);
    setEventError("");
    setPrivateError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const currentEvent = selectedEvent || events.find((event) => event.id === selectedEventId);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate("events")} aria-label="CampusConnect home">
          <span className="brand-mark">CC</span>
          <span><strong>CampusConnect</strong><small>Campus events, together</small></span>
        </button>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, Icon }) => (
            <button key={id} className={page === id || (id === "events" && page === "detail") ? "nav-link active" : "nav-link"} onClick={() => navigate(id)}>
              <Icon size={17} />{label}
            </button>
          ))}
        </nav>
        <button className={`account-button ${hasToken ? "connected" : ""}`} onClick={() => setShowTokenPanel(true)}>
          <LockKeyhole size={17} /><span>{hasToken ? "Account connected" : "Connect account"}</span>
        </button>
      </header>

      <main className="main-content">
        {demoMode && <div className="notice notice-info">
          <CalendarDays size={18} />
          <span>The event API is unavailable ({demoApiError}). You’re viewing sample events; demo registrations and participant counts are saved only in this browser.</span>
        </div>}
        {notice && <div className={noticeError ? "notice notice-error" : "notice notice-success"}>
          {noticeError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}<span>{notice}</span>
          <button className="notice-close" onClick={() => setNotice("")} aria-label="Dismiss"><X size={16} /></button>
        </div>}

        {page === "events" && <section>
          <div className="hero-row">
            <div><p className="eyebrow">YOUR CAMPUS, IN MOTION</p><h1>Find your next<br /><span>great experience.</span></h1>
              <p className="hero-copy">Discover workshops, talks, showcases, and the people who make campus life memorable.</p></div>
            <div className="hero-art" aria-hidden="true"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="art-star">✦</span><CalendarDays size={64} strokeWidth={1.2} /></div>
          </div>

          <div className="section-heading"><div><p className="eyebrow">THE CAMPUS CALENDAR</p><h2>Explore events <span className="count-pill">{events.length}</span></h2></div>
            <label className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search events" /></label>
          </div>
          <ErrorMessage>{eventError}</ErrorMessage>
          {eventsLoading ? <Loading>Loading events from your API…</Loading> : filteredEvents.length ? <div className="event-grid">
            {filteredEvents.map((event, index) => <button className="event-card" key={event.id} onClick={() => openEvent(event)}>
              <div className={`event-art event-art-${index % 4}`}><span>{String(event.title || "Campus event").slice(0, 1).toUpperCase()}</span><CalendarDays size={24} /></div>
              <div className="event-card-content"><div className="event-date"><CalendarDays size={15} />{formatDate(event.timestamp)}</div>
                <h3>{event.title || "Untitled event"}</h3><div className="event-meta"><span>{event.participant_count ?? 0} registered · {event.capacity ?? "—"} capacity</span><span className="card-arrow"><ArrowRight size={17} /></span></div></div>
            </button>)}
          </div> : <div className="empty-state"><CalendarDays size={28} /><h3>{search ? "No matching events" : "No events published yet"}</h3><p>{search ? "Try a different search." : "New campus events will appear here."}</p></div>}
        </section>}

        {page === "detail" && <section className="detail-page">
          <button className="back-link" onClick={() => navigate("events")}><ArrowLeft size={17} />Back to events</button>
          {detailLoading ? <Loading>Loading event details…</Loading> : eventError ? <ErrorMessage>{eventError}</ErrorMessage> : currentEvent && <>
            <div className="detail-hero"><div className="detail-art"><CalendarDays size={54} /><span>CampusConnect Event</span></div>
              <div className="detail-copy"><p className="eyebrow">EVENT DETAILS</p><h1>{currentEvent.title}</h1>
                <p className="detail-date"><CalendarDays size={18} />{formatDate(currentEvent.timestamp)}</p>
                <p className="detail-date"><UsersRound size={18} />Participants: {currentEvent.participant_count ?? 0} / {currentEvent.capacity ?? "Not set"}</p>
                <button className="primary-button" onClick={registerForEvent} disabled={savingRegistration || (demoMode && api.isDemoRegistered(currentEvent.id)) || eventIsFull(currentEvent)}>
                  {savingRegistration ? <LoaderCircle className="spin" size={18} /> : <Ticket size={18} />}
                  {savingRegistration ? "Registering…" : (demoMode && api.isDemoRegistered(currentEvent.id) ? "Already registered" : (eventIsFull(currentEvent) ? "Event full" : "Register for event"))}
                </button>
              </div></div>
          </>}
        </section>}

        {page === "tickets" && <section className="private-page">
          <p className="eyebrow">YOUR CAMPUS PLANS</p><h1>My registrations</h1><p className="page-intro">Events you’ve signed up for, all in one place.</p>
          <ErrorMessage>{privateError}</ErrorMessage>
          {privateLoading ? <Loading>Loading your registrations…</Loading> : registrations.length ? <div className="list-stack">
            {registrations.map((registration) => { const event = Array.isArray(registration.events) ? registration.events[0] : registration.events; return <article className="registration-row" key={registration.id}>
              <div className="mini-icon"><Ticket size={20} /></div><div className="grow"><h3>{event?.title || "Event registration"}</h3><p>{formatDate(event?.timestamp)}</p><small>Registered {formatDate(registration.createdAt)}</small></div>
            </article>; })}
          </div> : !privateError && <div className="empty-state"><Ticket size={28} /><h3>No registrations yet</h3><p>Browse events and register to see them here.</p><button className="text-button" onClick={() => navigate("events")}>Explore events <ArrowRight size={16} /></button></div>}
        </section>}

        {page === "organizer" && <section className="private-page">
          <p className="eyebrow">ORGANIZER TOOLS</p><h1>Attendee list</h1><p className="page-intro">Choose one of your events to view its registrations.</p>
          <label className="select-label">Event<select value={organizerEventId} onChange={(event) => setOrganizerEventId(event.target.value)}>
            <option value="">Select an event</option>{events.map((event) => <option value={event.id} key={event.id}>{event.title}</option>)}
          </select></label>
          <ErrorMessage>{privateError}</ErrorMessage>
          {privateLoading ? <Loading>Loading attendee list…</Loading> : attendees.length ? <div className="list-stack">
            {attendees.map((registration) => <article className="registration-row" key={registration.id}>
              <div className="avatar">{(registration.student?.email || "S").slice(0, 1).toUpperCase()}</div>
              <div className="grow"><h3>{registration.student?.email || "Student"}</h3><p>{registration.student?.role || "Student"}</p><small>Registered {formatDate(registration.createdAt)}</small></div>
              <span className="status-pill">Registered</span>
            </article>)}
          </div> : !privateError && organizerEventId && <div className="empty-state"><UsersRound size={28} /><h3>No attendees yet</h3><p>Registrations for this event will appear here.</p></div>}
          {!organizerEventId && !eventsLoading && <div className="empty-state"><CircleHelp size={28} /><h3>Select an event</h3><p>The attendee list is only available to that event’s organizer.</p></div>}
        </section>}
      </main>

      <footer className="footer"><span>CampusConnect</span><span>Made for campus communities</span></footer>

      {showTokenPanel && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowTokenPanel(false); }}>
        <section className="token-panel" role="dialog" aria-modal="true" aria-labelledby="token-title">
          <button className="modal-close" onClick={() => setShowTokenPanel(false)} aria-label="Close"><X size={19} /></button>
          <div className="token-icon"><LockKeyhole size={22} /></div><p className="eyebrow">AUTHENTICATION</p><h2 id="token-title">Connect your account</h2>
          <p>Paste a Supabase user access token to use registration and organizer features. The token is stored in this browser only.</p>
          <form onSubmit={saveToken}><label className="token-field">User access token<input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder={hasToken ? "Token saved — enter another to replace" : "Paste access token"} /></label>
            <button className="primary-button full-width" type="submit">{token ? "Save token" : "Remove saved token"}</button></form>
          <small>Use a signed-in user token. Never paste a Supabase secret or service-role key here.</small>
        </section>
      </div>}

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map(({ id, label, Icon }) => <button key={id} className={page === id || (id === "events" && page === "detail") ? "mobile-nav-item active" : "mobile-nav-item"} onClick={() => navigate(id)}><Icon size={20} /><span>{label}</span></button>)}
      </nav>
    </div>
  );
}
