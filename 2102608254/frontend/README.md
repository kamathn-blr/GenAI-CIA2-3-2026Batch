# CampusConnect React frontend

This folder is a Vite + React app. The older exported HTML screens remain nested in `stitch_campusconnect_frontend_application/` as design references; the runnable app is in `src/`.

## Run locally

1. Start the Flask backend from `backend` with `python app.py` (serves on `http://127.0.0.1:8000`).
2. The local Vite proxy sends `/api` requests to the Render backend. For a production build, set `VITE_API_BASE_URL` to the deployed backend URL.
3. From this folder run `npm install`, then `npm run dev`.

The API routes and request shapes are in `backend/app.py`. The backend root (`/`) lists the available routes.

Private registration and attendee routes require a Supabase user access token. Use **Connect account** in the app to set a signed-in user's token for this browser. Never use a service-role/secret key in the frontend.

When the events API is unavailable, the app shows sample events so the registration flow can be tried without credentials. Demo registrations and participant counts persist in that browser only; configure Supabase to save real registrations. Event responses include `participant_count`, which is updated from the registrations table.

## Render deployment

Deploy the backend as a Python web service with root directory `backend`, build command `pip install -r requirements.txt`, and start command `gunicorn app:app --bind 0.0.0.0:$PORT`. Set `SUPABASE_URL`, `SUPABASE_KEY`, and `FRONTEND_ORIGINS` in Render's environment settings.

Deploy the frontend as a static site with root directory `frontend`, build command `npm install && npm run build`, and publish directory `dist`. Set `VITE_API_BASE_URL` to the deployed backend URL in the frontend build environment. Set the backend's `FRONTEND_ORIGINS` to the deployed frontend origin.
