const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const DEMO_EVENTS_KEY = "campus_demo_events";
const DEMO_REGISTRATIONS_KEY = "campus_demo_registrations";

const demoEvents = [
  { id: "demo-buildathon", title: "Campus Buildathon", timestamp: "2026-11-12T09:00:00+05:30", capacity: 80, participant_count: 34 },
  { id: "demo-design-workshop", title: "UI/UX Design Workshop", timestamp: "2026-11-15T14:00:00+05:30", capacity: 40, participant_count: 18 },
  { id: "demo-cultural-night", title: "Cultural Night Live", timestamp: "2026-11-19T18:30:00+05:30", capacity: 150, participant_count: 96 },
  { id: "demo-ai-talk", title: "Careers in AI: Guest Talk", timestamp: "2026-11-22T11:00:00+05:30", capacity: 100, participant_count: 52 },
  { id: "demo-photo-walk", title: "Campus Photography Walk", timestamp: "2026-11-26T16:00:00+05:30", capacity: 30, participant_count: 12 },
  { id: "demo-robotics-lab", title: "Robotics Open Lab", timestamp: "2026-11-29T10:00:00+05:30", capacity: 50, participant_count: 27 },
];

function readDemoValue(key, fallback) {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved) : fallback;
}

function writeDemoValue(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getAccessToken() {
  const direct = localStorage.getItem("campus_access_token");
  if (direct) return direct;
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
    try {
      const session = JSON.parse(localStorage.getItem(key));
      if (session?.access_token) return session.access_token;
    } catch {
      // Ignore unrelated or stale local storage values.
    }
  }
  return null;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error(`Could not reach ${API_BASE_URL}. Check the API URL and that the backend is running.`);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.detail || payload?.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export const api = {
  baseUrl: API_BASE_URL,
  getEvents: () => request("/api/events"),
  getEvent: (id) => request(`/api/events/${encodeURIComponent(id)}`),
  createRegistration: (eventId) => request("/api/registrations", {
    method: "POST",
    body: JSON.stringify({ event_id: eventId }),
  }),
  getMyRegistrations: () => request("/api/me/registrations"),
  getEventRegistrations: (id) => request(`/api/events/${encodeURIComponent(id)}/registrations`),
  getDemoEvents() {
    const events = readDemoValue(DEMO_EVENTS_KEY, demoEvents);
    if (!localStorage.getItem(DEMO_EVENTS_KEY)) writeDemoValue(DEMO_EVENTS_KEY, events);
    return events;
  },
  getDemoRegistrations() {
    return readDemoValue(DEMO_REGISTRATIONS_KEY, []);
  },
  getDemoEventRegistrations(eventId) {
    return this.getDemoRegistrations().filter((registration) => registration.event_id === eventId);
  },
  isDemoRegistered(eventId) {
    return this.getDemoRegistrations().some((registration) => registration.event_id === eventId);
  },
  createDemoRegistration(eventId) {
    const events = this.getDemoEvents();
    const event = events.find((item) => item.id === eventId);
    if (!event) throw new Error("Event not found");

    const registrations = this.getDemoRegistrations();
    if (registrations.some((registration) => registration.event_id === eventId)) {
      throw new Error("You’re already registered for this event");
    }
    if (event.participant_count >= event.capacity) throw new Error("Event is full");

    const registration = {
      id: `demo-${Date.now()}`,
      event_id: eventId,
      createdAt: new Date().toISOString(),
      student: { email: "You", role: "Student" },
      events: event,
    };
    event.participant_count += 1;
    writeDemoValue(DEMO_EVENTS_KEY, events);
    writeDemoValue(DEMO_REGISTRATIONS_KEY, [...registrations, registration]);
    return registration;
  },
  setAccessToken(token) {
    if (token) localStorage.setItem("campus_access_token", token.trim());
    else localStorage.removeItem("campus_access_token");
  },
  hasAccessToken: () => Boolean(getAccessToken()),
};
