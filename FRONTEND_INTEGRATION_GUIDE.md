# Opekkha Frontend Integration Guide

This guide records contracts implemented by this backend as inspected on 2026-11-24. It is intended for the standalone passenger React frontend. Endpoint and response examples below are illustrative values in the implemented shape; IDs, times, fares, and provider results vary at runtime. No undocumented behavior should be inferred.

## 1. Project and environment

### Base URL and prefix

The Express app listens on `PORT` (default `8000`) on `0.0.0.0`. API routes are mounted at `BASE_URL` (default `/api/v1`). With local defaults, the API base is `http://localhost:8000/api/v1`; the health checks are at `GET http://localhost:8000/` and `GET http://localhost:8000/health`, outside the API prefix.

For the frontend, configure a single base URL such as `http://localhost:8000/api/v1`. The backend itself does not define the frontend development server URL; `.env.example` sets `CLIENT_URL=http://localhost:3000`.

### Environment variables

Verified from `.env.example` and runtime configuration:

| Variable | Required/behavior |
|---|---|
| `PORT` | Optional; defaults to 8000. |
| `BASE_URL` | Optional; defaults to `/api/v1`. |
| `CLIENT_URL` | Optional; CORS origin setting. If unset, Express and Socket.IO use `origin: true` (reflect requesting origin). |
| `DB_URL` | Required MongoDB connection string. |
| `DB_NAME` | Optional; defaults to `opekkha`. |
| `JWT_ACCESS_SECRET` | JWT signing/verification secret; alternatively code accepts `JWT_SECRET`. A secret is required for auth. |
| `JWT_EXPIRES_IN` | Optional; defaults to `1d`. JWT library accepts its configured duration; cookie max-age parser recognizes integer seconds/minutes/hours/days and otherwise uses 24h. |
| `REDIS_URL` | Required for OTP send/verify. |
| `OTP_HASH_SECRET` | OTP HMAC secret; falls back to `JWT_ACCESS_SECRET`/`JWT_SECRET`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Mail transport configuration used to send OTP. `MAIL_FROM` is also an implementation fallback for sender address. OTP send returns 503 if transport cannot be configured. |
| `BARIKOI_API_KEY` | Required by Barikoi-backed location search, details, autocomplete and reverse geocoding. |
| `BARIKOI_TIMEOUT_MS` | Optional; valid integer 1–60000, default 8000ms. |
| `DEFAULT_FARE_PER_KM`, `DEFAULT_MIN_FARE` | Optional fallback fare values, defaults 5 and 10 respectively when route fare settings cannot be used. |
| `GPS_FRESHNESS_SECONDS` | Optional; positive numeric threshold. Default is 120 seconds. |
| `NODE_ENV` | Cookie `secure` is true only when exactly `production`. |

Do not put backend secrets (JWT, OTP, SMTP, Barikoi) in a browser frontend environment. The client should call this backend.

### Network, CORS, cookies, deployment

The server binds to all interfaces, so a frontend on another device on the same LAN can reach it via the backend machine's LAN IP if firewall/network rules permit. Use that IP as the API host; `localhost` on a phone refers to the phone itself. Configure `CLIENT_URL` to the exact frontend origin, including scheme and port. Express and Socket.IO both enable credentials. When `CLIENT_URL` is unset, origin reflection is enabled, which is not a production allowlist.

The auth cookie is named `accessToken`, is HttpOnly, path `/`, SameSite `Lax`, and has max-age derived from JWT expiry. `secure` is enabled in production only. Browser JS cannot read it. For fetch/XHR across origins use `credentials: "include"` / Axios `withCredentials: true`; configure the frontend dev proxy or backend `CLIENT_URL` accordingly. Truly cross-site deployments may require SameSite=None and Secure, but this backend currently emits SameSite=Lax; cross-site cookie behavior is therefore a deployment constraint, not a frontend setting to assume away. HTTPS is required for production secure cookies. Bearer-token auth is also implemented for REST and Socket.IO, avoiding cookie reliance when the frontend explicitly keeps the returned token in memory; storage policy is a frontend decision.

Production should set a stable exact `CLIENT_URL`, HTTPS, strong secrets, accessible MongoDB and Redis, and working SMTP/Barikoi credentials. The app's `/health` response reports `database: "connected"` without checking Redis, SMTP, or Barikoi. No frontend deployment host or production API URL is defined in this repository.

## 2. Authentication

All auth paths below are relative to the configured API prefix (normally `/api/v1`). JSON bodies use `Content-Type: application/json`. Responses shown are exact implemented field names; Mongo IDs and token values are runtime values.

### `POST /auth/register`

Authentication: none. Body: `{ "name": string, "email": string, "password": string }`. Name is trimmed and must be nonempty; email is trimmed/lowercased and validated; password must be a string of at least 8 characters. Registration creates an unverified passenger account and does not issue a token.

Success: HTTP 201:
```json
{
  "success": true,
  "message": "Account created. Send and verify the email OTP before logging in.",
  "user": { "id": "65f000000000000000000001", "name": "Amina Rahman", "email": "amina@example.com", "emailVerified": false },
  "next": { "method": "POST", "endpoint": "/api/v1/auth/otp/send", "body": { "email": "amina@example.com" } }
}
```
Errors: 400 `{success:false,message:"Name, valid email, and password are required"}`, 400 password message `"Password must be at least 8 characters"`, 400 schema validation message (Mongoose message), 409 `"An account with this email already exists"`, 500 `"Unable to create account"`.

### `POST /auth/otp/send`

Authentication: none. Body: `{ "email": string }`; normalized email must be valid. OTP expires after 5 minutes; another send is blocked for 60 seconds; Redis tracks at most 5 incorrect verification attempts. Success HTTP 200: `{"success":true,"message":"Verification code sent"}`.

Errors: 400 `"Enter a valid email address"`; 409 verified existing account `"An account with this email already exists"`; 429 cooldown `"Please wait before requesting another code"`; 503 `"Email delivery is not configured"`; 500 `"OTP hashing is not configured"` or `"Unable to send verification code"`.

### `POST /auth/otp/verify`

Authentication: none. Body: `{ "email": string, "otp": string }`. Email is normalized; OTP must be exactly six decimal digits. Success HTTP 200 is either `{"success":true,"message":"Email verified"}` or, if already verified in Redis, `{"success":true,"message":"Email already verified"}`. Verification marks a matching existing user's email verified, if present; the controller still returns success when no such user update occurs. It issues no token/cookie.

Errors: 400 `"A valid email and 6-digit code are required"`; 400 `"Code is invalid or expired"`; 429 `"Too many incorrect attempts. Request a new code"`; 500 `"OTP verification is not configured"` or `"Unable to verify code"`.

### `POST /auth/login`

Authentication: none. Body: `{ "email": string, "password": string }`. Email is normalized/validated; password must be a nonempty string. Success HTTP 200 sets the auth cookie and returns a JWT:
```json
{
  "success": true,
  "accessToken": "<JWT>",
  "user": { "id": "65f000000000000000000001", "name": "Amina Rahman", "email": "amina@example.com", "role": "user" }
}
```
Errors: 400 `"Valid email and password are required"`; 401 `"Invalid email or password"`; 403 `"Verify your email before logging in"`; 500 `"Unable to log in"`.

### `POST /auth/logout`

No auth middleware is applied. No request body is read. HTTP 200 clears `accessToken` using the same cookie options (minus max-age), response `{"success":true,"message":"Logged out successfully"}`. There are no controller-defined error branches.

### `GET /auth/me`

Authentication required: `Authorization: Bearer <JWT>` or `accessToken` cookie. Success HTTP 200:
```json
{ "success": true, "user": { "id": "65f000000000000000000001", "name": "Amina Rahman", "email": "amina@example.com", "role": "user" } }
```
Auth middleware errors: 401 `"Authentication required"`, 401 `"Invalid or expired token"`, 500 `"Authentication is not configured"`. Successful login returns both cookie and token; bearer auth takes precedence over cookie for REST requests.

### Frontend login and restoration

1. Register, then call OTP send and verify. The six-digit code is delivered by email; no OTP is returned by API.
2. Login with email/password. Keep the returned user and token as needed. Cookie-based requests require credentials enabled. A bearer token may instead be sent as `Authorization: Bearer <accessToken>`.
3. On app load, call `GET /auth/me` with credentials and/or the current bearer token. A 200 response restores the user; a 401 means clear local session state and show logged out. The backend does not expose a refresh-token endpoint; login is the token issuance path. Cookie expiration is not refreshed by `/me`.
4. Logout calls `POST /auth/logout` and clears client state. If the frontend retained a bearer token, it must discard it itself; logout only clears the cookie and does not revoke a JWT already issued.

## 3. Passenger GPS and destination search

Browser GPS is needed by active-trip search for the passenger's current coordinates. Request it through browser geolocation in a secure context (HTTPS, with localhost treated specially by browsers) and handle permission denial, unavailable position, and timeout in the UI. The backend does not request or store the passenger GPS during search. It needs a destination coordinate as well.

All `/locations/*` routes require authenticated user (any authenticated role at middleware level). Location calls use Barikoi and return normalized provider results.

### `GET /locations/autocomplete`

Query: required `q` (nonempty, max 200 characters); optional `district`, `city`, `area`, `thana`, `sub_district`, `union`, `type`, `bbox`, `bangla`, `latitude`, `longitude`, `country_code`. Latitude and longitude must be supplied together; if city or area is given, district is required. Coordinates are validated as longitude [-180,180], latitude [-90,90]. Success:
```json
{ "success": true, "data": { "places": [ {
  "location": { "type": "Point", "coordinates": [90.4, 23.8] },
  "id": "provider-value", "placeCode": "provider-code", "name": "Place",
  "address": "Address", "city": "Dhaka", "district": "Dhaka"
} ] } }
```
Optional fields are only present if Barikoi supplies them. Normalizer supports `id, placeCode, uCode, address, addressBn, name, city, cityBn, area, areaBn, district, thana, subDistrict, postCode, placeType, subType`. Empty provider result is `places: []`.

### `GET /locations/details`

Required query: `placeCode`, `sessionId`; both nonempty strings. Success: `{ "success": true, "data": { "place": { "placeCode": "...", "location": { "type": "Point", "coordinates": [90.4, 23.8] }, "...provider-normalized optional fields": "..." } } }`. Details requires valid coordinates in the provider response. Normalized place fields include address/name and Bangla variants, city/area/district/thana/sub-district/post code/type fields where provided.

### Destination selection and coordinate order

The intended autocomplete/details sequence is provider-backed, but no separate frontend selection endpoint exists. Select a candidate and resolve details with its `placeCode` plus autocomplete's provider session ID where available (the search endpoint also returns a `sessionId`). Use the resulting GeoJSON `location.coordinates` for active trip search. GeoJSON and all backend route/GPS points are **[longitude, latitude]**. The active search query names remain explicit: `latitude`, `longitude`, `destinationLatitude`, `destinationLongitude`.

The backend also implements `GET /locations/search?q=...` (same nonempty/max 200 validation; response `data: {places, sessionId}`), and `GET /locations/reverse-geocode?longitude=...&latitude=...` (response `data` normalized address/location). Barikoi errors use `{success:false,code,message}`; known statuses include 400 invalid query/coordinates/filters, 404 provider place not found, 502 provider/network/invalid response, 503 provider configuration/rate limit, and 504 timeout.

## 4. Active bus discovery

### `GET /trips/search/active`

Authentication: required; account role must be `user` (passenger), otherwise 403. Required query parameters: `latitude`, `longitude`, `destinationLatitude`, `destinationLongitude`. Each must be numeric and in range. The controller converts them to GeoJSON order `[longitude, latitude]`.

Success HTTP 200:
```json
{
  "success": true,
  "data": [{
    "trip": { "_id": "65f000000000000000000010", "status": "started", "startTime": "2026-11-24T03:00:00.000Z" },
    "bus": { "_id": "65f000000000000000000020", "busName": "Opekkha Express", "busNumber": "DHA-1234", "busType": "AC", "capacity": 40 },
    "company": { "_id": "65f000000000000000000030", "name": "Example Transport", "logo": "https://example.test/logo.png" },
    "route": { "_id": "65f000000000000000000040", "routeNo": "1", "routeName": "Uttara - Motijheel" },
    "currentLocation": { "latitude": 23.8, "longitude": 90.4, "timestamp": "2026-11-24T03:10:00.000Z", "gpsAgeMs": 12000, "freshness": "fresh" },
    "boardingStop": { "name": "Farmgate", "slug": "farmgate", "order": 3, "distanceFromStart": 8.2 },
    "destinationStop": { "name": "Shahbag", "slug": "shahbag", "order": 4, "distanceFromStart": 10.1 },
    "availableSeats": 12,
    "fare": { "distanceKm": 1.9, "farePerSeat": 10, "isEstimated": false, "totalFareForOneSeat": 10, "valueType": "calculated" },
    "passengerToBusDistanceMeters": 450,
    "passengerToDestinationRouteDistanceMeters": 1900,
    "matching": { "status": "matched", "busProgressMeters": 9000, "boardingProgressMeters": 10000, "destinationProgressMeters": 12000, "busToRouteDistanceMeters": 35 }
  }],
  "gpsFreshnessThresholdMs": 120000
}
```
`passengerToDestinationRouteDistanceMeters` is omitted when not computable. Company logo may be absent/null depending on data. Fare values depend on route configuration and fallback settings. Empty results are HTTP 200 `{"success":true,"data":[],"gpsFreshnessThresholdMs":120000}`.

Errors: 400 missing/invalid coordinates: `{success:false,message:"Valid latitude, longitude, destinationLatitude and destinationLongitude are required"}`; 401 auth middleware failure; 403 non-passenger `"Passenger account required"`; 422 when active trips exist but none can be reliably matched because route geometry is unavailable: `{"success":false,"message":"Active trips exist but route progress cannot be matched reliably","matchStatus":"unavailable_route_geometry"}`; 400 invalid DB cast data; 500 `"Unable to search active trips"`.

### Filtering and matching behavior

The controller scans started trips, then keeps only active buses and companies, active verified drivers assigned to that bus, and matching trip/bus route IDs. GPS must be a valid GeoJSON point and fresh; default threshold is 120000ms, configurable by `GPS_FRESHNESS_SECONDS`. Up to 30 seconds of future timestamp skew is accepted by freshness calculation. Stale/unavailable GPS entries are skipped.

Route match requires `geometryStatus: "complete"`, valid connected route LineString/pathSegments, at least two ordered stops with verified coordinates, each stop within 1000m of route geometry, ascending stop order and distance, and bus within 500m of route geometry. Passenger origin and destination each must be within 1000m of verified stops. Candidate destination must be after origin and both stops must still be ahead of bus progress. An active trip that is unmatchable increments an internal counter; 422 is returned only if there are no results and at least one trip was unmatchable. If some matchable trips simply do not fit the journey, response is 200 with empty data.

Fare is calculated between the matched boarding/destination stops. The fare utility returns `distanceKm`, `farePerSeat`, `isEstimated`; response also includes `totalFareForOneSeat` (same as per-seat) and `valueType` (`estimated` or `calculated`). Available seats are bus capacity minus trip bookedSeats; zero-seat trips are excluded. Results sort by passenger-to-bus straight-line distance ascending.

No passenger booking is required for this search or for eligible passenger live tracking (see section 6).

## 5. Scheduled search and booking

Scheduled discovery is optional if the MVP only shows buses already in service. Use it for future departures and booking.

### `GET /trips/search` (scheduled)

Authentication required; route does not impose a passenger-role check. Required query `origin`, `destination` are names matching route endpoints, stop names, or slugs. Optional: `routeId` (Mongo ObjectId), `routeNo`, `companyId` (Mongo ObjectId), `busType`, `departureFrom`, `departureTo` (date parseable values), `page`, `limit`. Pagination defaults page 1/limit 20, clamps page >=1 and limit 1..100. Search resolves route journey in forward route order; it returns scheduled future trips with active bus/company and active verified assigned driver and at least one available seat. Success `{success:true,data:[{trip:{_id,status,scheduledAt},bus:<selected bus fields with populated companyId>,route:<selected route>,driver:{_id,name,phone},availableSeats,fare:{distanceKm,farePerSeat,isEstimated,totalFareForOneSeat}}],pagination:{page,limit,total,pages}}`. No match is 200 with empty data and zero totals. Errors 400 missing origin/destination, invalid IDs/routeNo/date, 400 cast filter, 500 search failure.

### `GET /trips/:tripId/passenger-details`

Authentication required. Optional query `origin`, `destination`; defaults to route from/to. Returns `{success:true,data:{trip,availableSeats,fare}}` for a bookable scheduled trip. Invalid ID 400; not bookable 404; invalid stop order 400.

### Booking endpoints

All require authentication, with passenger-only checks on create and cancel.

- `POST /bookings`: body `{tripId,seatCount,origin,destination}`; seatCount integer 1..20; origin/destination nonempty strings valid in route order. Success 201 `{success:true,data:<booking document>,fare:{farePerSeat,totalFare,distanceKm,isEstimated}}`. Errors 400 invalid body/stop order, 403 passenger account required, 409 trip unavailable/capacity/duplicate active booking, 503 if MongoDB transactions unsupported, 500 other failure. Requires transaction-capable Mongo deployment.
- `GET /bookings`: optional `page`, `limit`, `status=confirmed|cancelled|completed`; passenger sees own bookings, admin sees all. Returns `{success:true,data:[...populated bookings],pagination:{page,limit,total,pages}}`.
- `GET /bookings/:bookingId`: returns `{success:true,data:<populated booking>}`; invalid ID 400, not found 404, another passenger 403.
- `PATCH /bookings/:bookingId/cancel`: no body; passenger only; confirmed own booking cancellation returns `{success:true,data:<booking>}`; 400 invalid ID, 403 role, 404 confirmed own booking not found, 503 transaction support required, 500 otherwise.

Booking document fields include `passengerId`, `tripId`, `seatCount`, `farePerSeat`, `totalFare`, `status`, `bookingReference`, `origin`, `destination`, `distanceKm`, `isEstimated`, timestamps. Payment processing is not implemented in these endpoints.

## 6. Live tracking and Socket.IO

Socket.IO is attached to the same HTTP host/port and uses the same configured CORS origin and credentials. Authenticate at handshake with one of: `auth: { token: "<JWT>" }`, `Authorization: Bearer <JWT>` handshake header, or the `accessToken` cookie. The server verifies JWT and loads user; failure rejects connection with Socket.IO error `"Authentication required"` or `"Invalid or expired token"`. Browser Socket.IO clients can use `withCredentials: true` for cookie auth; browser APIs may not permit custom Authorization headers, so `auth.token` is the practical bearer option.

### Subscribe

Emit `tracking:subscribe:trip` with `{ "tripId": "<started trip ObjectId>" }` and an acknowledgement callback. Access is granted to admin, the assigned verified active driver, or a user/passenger only when trip is an eligible live trip. Passenger eligibility requires started trip, active bus/company/driver, verified assigned driver and matching route, fresh valid GPS. No booking check is performed.

Success acknowledgement:
```json
{ "success": true, "room": "tracking:trip:65f000000000000000000010", "tripId": "65f000000000000000000010", "currentLocation": { "type": "Point", "coordinates": [90.4, 23.8], "timestamp": "2026-11-24T03:10:00.000Z" }, "gpsAgeMs": 12000, "freshness": "fresh", "gpsFreshnessThresholdMs": 120000 }
```
Error acknowledgements: `{success:false,message:"Invalid tripId"}`, `"Active trip not found"`, `"You are not authorized to track this trip"`, or `"Trip has ended"`. The lookup only finds `status:"started"`. A final started-status check after joining closes a race with trip ending. If an unexpected exception occurs it acknowledges `"Invalid tripId"`.

### Unsubscribe and live events

Emit `tracking:unsubscribe:trip` with `{ "tripId": "<trip ObjectId>" }`; ack is `{success:true}`; invalid value ack `{success:false,message:"A valid tripId is required"}`.

Server emits `tracking:location` to the trip room when an assigned driver posts a location:
`{tripId,busId,routeId,coordinates:[longitude,latitude],longitude,latitude,timestamp}`.
It emits `tracking:trip-ended` when a trip ends:
`{tripId,busId,routeId,status,endTime}`; room members are then removed from the room. The frontend should stop tracking UI/state on this event and may refresh discovery. On disconnect/reconnect, reconnect and subscribe again, then use the acknowledgement's currentLocation as a fresh snapshot; the server does not automatically restore rooms. Socket.IO library reconnection is available but no application-specific retry policy is implemented.

GPS freshness default 120 seconds (`GPS_FRESHNESS_SECONDS` override). Socket ack reports freshness metadata; passenger discovery and passenger eligibility require fresh GPS. REST tracking views include `gpsAgeMs` and `freshness` for a stored location, but may still return a stale location for authorized admin/driver/company access.

### REST tracking

- `GET /tracking/bus/:busId`: auth required. Admin, assigned active verified driver, active company owner, or passenger eligible under fresh live-trip rules. Returns `{success:true,data:{_id,busId,routeId,startTime,bus:{_id,busName,busNumber},currentLocation:{type,coordinates,timestamp,gpsAgeMs,freshness}}}`. 400 bad ID, 404 no started trip, 403 unauthorized, 500 failure.
- `GET /tracking/route/:routeId`: same auth; returns authorized visible started trips as `{success:true,data:[trackingView...]}`; 400 invalid ID, 500 failure.
- `GET /tracking/company`: active company owner only (company ownership middleware), returns company trips with populated bus/route/driver data. 403 no active ownership, 500 failure.
- Driver location write `PATCH /trips/:tripId/location`: authenticated assigned active verified driver only, body `{latitude:number,longitude:number,timestamp?:date}`; omitted timestamp becomes server now. Coordinates validated; timestamp cannot be older than freshness threshold or >30 seconds future; only newer location replaces existing. Success `{success:true,data:{tripId,currentLocation:{type:"Point",coordinates:[longitude,latitude],timestamp}}}`; 400 invalid coordinates/date/stale time, 403 driver/assignment/trip restriction, 409 trip ended or newer fix already saved, 500 otherwise. This is driver-facing, not a passenger endpoint.

## 7. Frontend API integration reference

| Feature | Method and path (under API base) | Authentication | Request | Response / usage |
|---|---|---|---|---|
| Register | POST `/auth/register` | No | JSON name,email,password | 201 user + next OTP action |
| Send OTP | POST `/auth/otp/send` | No | JSON email | 200 message; begin email code step |
| Verify OTP | POST `/auth/otp/verify` | No | JSON email,otp | 200 message; then login |
| Login | POST `/auth/login` | No | JSON email,password | 200 accessToken,user; establish session |
| Logout | POST `/auth/logout` | No | None | 200 message; clear frontend state |
| Restore session | GET `/auth/me` | Bearer or cookie | None | 200 user; call on startup |
| Autocomplete | GET `/locations/autocomplete` | Yes | q + optional filters | normalized places; destination picker |
| Place details | GET `/locations/details` | Yes | placeCode,sessionId | normalized place with Point; destination coordinates |
| Scheduled search | GET `/trips/search` | Yes | origin,destination + filters | trips and pagination; optional future-trip MVP |
| Active discovery | GET `/trips/search/active` | Yes, passenger | four coordinates | sorted live trip candidates |
| Trip details | GET `/trips/:tripId/passenger-details` | Yes | optional origin,destination | bookable trip/fare; optional booking flow |
| Create booking | POST `/bookings` | Yes, passenger | tripId,seatCount,origin,destination | booking + fare; optional |
| List bookings | GET `/bookings` | Yes | page,limit,status | own booking history; optional |
| Get/cancel booking | GET `/bookings/:bookingId`, PATCH `.../cancel` | Yes | ID / no body | booking detail/cancel; optional |
| Subscribe live | Socket event `tracking:subscribe:trip` | Socket JWT | tripId + ack | snapshot + room membership |
| Unsubscribe live | Socket event `tracking:unsubscribe:trip` | Socket JWT | tripId + ack | success boolean |
| Bus tracking | GET `/tracking/bus/:busId` | Yes + access rule | busId | current authorized tracking snapshot |
| Route tracking | GET `/tracking/route/:routeId` | Yes + access rule | routeId | visible snapshots |

### RTK Query example

Example assumes cookie authentication and a configured base URL. Use either cookie credentials or a bearer token; do not assume cookies are readable by JS. If using bearer tokens, add the header in `prepareHeaders` and keep the token according to the frontend's security policy.

```js
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const opekkhaApi = createApi({
  reducerPath: "opekkhaApi",
  baseQuery: fetchBaseQuery({
    baseUrl: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1",
    credentials: "include",
    prepareHeaders: (headers, { getState }) => {
      const token = getState().auth?.accessToken;
      if (token) headers.set("authorization", `Bearer ${token}`);
      headers.set("content-type", "application/json");
      return headers;
    },
  }),
  endpoints: (build) => ({
    me: build.query({ query: () => "/auth/me" }),
    login: build.mutation({ query: (body) => ({ url: "/auth/login", method: "POST", body }) }),
    logout: build.mutation({ query: () => ({ url: "/auth/logout", method: "POST" }) }),
    register: build.mutation({ query: (body) => ({ url: "/auth/register", method: "POST", body }) }),
    sendOtp: build.mutation({ query: (body) => ({ url: "/auth/otp/send", method: "POST", body }) }),
    verifyOtp: build.mutation({ query: (body) => ({ url: "/auth/otp/verify", method: "POST", body }) }),
    autocomplete: build.query({
      query: (params) => ({ url: "/locations/autocomplete", params }),
    }),
    placeDetails: build.query({
      query: (params) => ({ url: "/locations/details", params }),
    }),
    activeTrips: build.query({
      query: ({ latitude, longitude, destinationLatitude, destinationLongitude }) => ({
        url: "/trips/search/active",
        params: { latitude, longitude, destinationLatitude, destinationLongitude },
      }),
    }),
    scheduledTrips: build.query({
      query: (params) => ({ url: "/trips/search", params }),
    }),
    passengerTrip: build.query({
      query: ({ tripId, ...params }) => ({ url: `/trips/${tripId}/passenger-details`, params }),
    }),
    createBooking: build.mutation({ query: (body) => ({ url: "/bookings", method: "POST", body }) }),
    bookings: build.query({ query: (params) => ({ url: "/bookings", params }) }),
    cancelBooking: build.mutation({
      query: (bookingId) => ({ url: `/bookings/${bookingId}/cancel`, method: "PATCH" }),
    }),
  }),
});
```

Socket.IO uses its client package separately from RTK Query. Browser example:
```js
const socket = io(API_ORIGIN, {
  withCredentials: true, // cookie path
  // Or: auth: { token: accessToken } for bearer path
});
socket.emit("tracking:subscribe:trip", { tripId }, (ack) => {
  if (ack.success) setLocation(ack.currentLocation);
});
socket.on("tracking:location", updateLocation);
socket.on("tracking:trip-ended", stopTracking);
```
No backend contract for a passenger-specific REST endpoint to list all eligible active trips exists beyond coordinate-based `/trips/search/active`.

## 8. Passenger frontend

Suggested passenger MVP flow based on implemented contracts:

1. Create account and complete email OTP, then login.
2. Restore session with `GET /auth/me` on app startup.
3. Ask for GPS permission and let the passenger search/select a destination via autocomplete and details.
4. Call active trip search with current GPS and destination coordinates. Treat 200 empty results as no currently matchable bus; treat 422 as route geometry not reliably matchable and present a retry/alternate discovery state.
5. Display returned boarding/destination stop, fare, seat count and distances. Re-query periodically or when the passenger requests refresh; no polling interval is specified by backend.
6. Subscribe to a selected trip's Socket.IO room for live location. Use acknowledgement snapshot, then live events. Handle stale GPS metadata and trip-ended event; resubscribe after reconnect.
7. Scheduled search and booking can be added when required. Booking is transaction-backed, but payment integration is not implemented.

### Verified gaps and cautions

- `/auth/email/validate` exists but was not part of the requested auth list; OTP send itself detects an already verified account.
- Location routes are authenticated, although search intent might commonly be used before login.
- There is no refresh endpoint or token revocation mechanism.
- Backend's cookie SameSite is Lax; cross-site frontend deployment may need backend deployment changes.
- `GET /health` is not a full dependency health check.
- Socket location events are emitted only after successful driver REST location updates; this repo does not define mobile GPS sampling cadence.
- Active search depends on complete route geometry and verified stop GPS; the code may return 422 when it cannot safely match geometry.
- Example Barikoi result fields are conditional and provider-dependent; only normalized fields listed above are guaranteed by the normalizer.

