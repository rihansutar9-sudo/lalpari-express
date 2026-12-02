# Lalpari Express — full-stack starter project

A responsive bus reservation **demo** with:
- Route/date search and sample timetable results
- Account registration and login
- Seat selection and server-side seat conflict checks
- Booking confirmation and PNR lookup
- Persistent data in `data/db.json`
- Mobile-friendly layout

## Important limitations
- This is an independent demo project, **not an official GSRTC website**.
- Bus names, times, fares, ratings, and available seats are sample data and are not verified live schedules.
- There is no connection to GSRTC inventory, ticketing, or payment systems. Do not present demo bookings as valid travel tickets.
- Payment is not collected. Before a public launch, add HTTPS, security review, backups, rate limiting, privacy/terms pages, and a real authorized transport data/booking integration.

## Run locally
1. Install Node.js 18 or newer.
2. Extract this ZIP and open a terminal in the `lalpari_express` folder.
3. Run `npm start`.
4. Open `http://localhost:3000`.

No npm packages are required. The server uses Node.js built-in modules only.

## Data
The server creates `data/db.json` automatically and saves users and bookings there. This is suitable for a local demo, not a production multi-server deployment. Back up the data file and use a proper database for production.

## Project structure
- `server.js` — API, authentication, booking and PNR logic
- `public/index.html` — app structure
- `public/styles.css` — responsive styling
- `public/app.js` — frontend interactions
- `data/db.json` — created on first run
