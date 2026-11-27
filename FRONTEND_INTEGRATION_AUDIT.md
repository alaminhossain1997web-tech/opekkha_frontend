# Opekkha Backend–Frontend Integration Audit

**Audit scope:** source code in this backend checkout, including models, route registration, controllers, middleware, tracking utilities and the integration guide. **No database was queried.** No React app or `api.js` exists in this checkout, so frontend endpoint declarations and component usage cannot be verified. The API examples below describe response shapes built by the current controller code; IDs, dates and external provider fields are illustrative.

## Findings at a glance

- API base prefix defaults to `/api/v1`; server port defaults to `8000`.
- Passenger search, booking, driver GPS, REST tracking and authenticated Socket.IO paths are implemented.
- New master routes use external `routeCode` (`R01`… variants); Stops use `stopCode` (`S01`…); Mongo `_id` is used for API route/Trip/Bus IDs.
- MasterStop admin review is incomplete: only a pending-to-verified write exists. There is no rejection, re-review, or correction flow, and no `reviewedBy`, `reviewedAt`, or `rejectionReason` schema fields.
- Route Master admin endpoints exist for legacy mapping and Barikoi geometry generation. No standalone route fare-policy endpoint exists; approved fare inputs can only be supplied in the geometry-generation request.
- No frontend source was available to validate API usage, RTK Query tags, hooks, or Socket.IO client subscriptions.

## 1. Backend architecture overview

`index.js` mounts Express routes at `BASE_URL || /api/v1`, configures JSON, cookies and CORS, then opens MongoDB and Socket.IO. `routes/index.js` composes auth, companies, buses, drivers, trips, tracking, bookings, locations, road-route preview and admin route groups. Authenticated REST uses bearer JWT or the `accessToken` cookie. Admin and company-owner checks are separate middleware.

The codebase includes route/stop master schemas, route and trip fare utilities, Barikoi adapters, GPS freshness and route-progress helpers, and focused Node tests. These source tests establish intended examples but are not a substitute for a live provider or deployment integration check.

Environment settings read by runtime code include `PORT`, `BASE_URL`, `CLIENT_URL`, `DB_URL`, `DB_NAME`, `JWT_ACCESS_SECRET` (fallback `JWT_SECRET`), `JWT_EXPIRES_IN`, `REDIS_URL`, `OTP_HASH_SECRET`, SMTP settings, `GOOGLE_CLIENT_ID`, `BARIKOI_API_KEY`, `BARIKOI_TIMEOUT_MS`, `GPS_FRESHNESS_SECONDS`, `DEFAULT_FARE_PER_KM`, and `DEFAULT_MIN_FARE`. Barikoi, Redis, SMTP, Google sign-in, and live deployment configuration are not verified from source alone. `/health` returns a fixed `database: "connected"` value; it is not an end-to-end dependency check.

## 2. Model and relationship reference

| Model | Main fields / enums | References and indexes |
|---|---|---|
| `User` | name, email, `emailVerified`, role `user\|admin`, role history, hidden password, optional Google ID | Unique email; sparse unique Google ID; role history references User. |
| `BusCompany` | name, nameEn, optional `externalCompanyCode`, contact/logo/address, `isActive`, ownerUserId | ownerUserId → User; unique name, sparse unique external code, partial unique owner. |
| `MasterStop` | stopCode, Bangla/English name, GeoJSON Point `[lng,lat]`, isMajor, `verificationStatus: pending\|verified`, verificationFlags, source, verifiedBy, verifiedAt | Unique stopCode. No rejection or review metadata fields. |
| `BusRoute` | routeCode/routeNo, name/from/to, companyId, color, ordered embedded Stops, masterStopIds, totalDistance, distanceStatus, fare inputs, path/pathSegments, geometryStatus and metadata, isActive | companyId → BusCompany; stopId/masterStopIds → MasterStop. Unique `(routeNo,from,to)` and sparse unique routeCode. Geometry status enum `complete\|partial\|estimated\|unavailable`; distance status `known\|unknown`. |
| Embedded Route Stop | stopCode, stopId, names, slug, order, distanceFromStart, optional Point and `locationStatus: unverified\|verified`, source/verifier/time | stopId → MasterStop; sequence is embedded per Route. No unique order constraint is declared in schema. |
| `Bus` | busName, busNumber, companyId, routeId, type, capacity, registrationNumber, isActive | Company and Route references; unique busNumber and registrationNumber. Physical vehicle identity is Mongo `_id`/registration, never routeCode. |
| `Driver` | userId, companyId, assignedBus, license, phone, active/available, verification `pending\|verified\|rejected` | User, Company, Bus refs; unique user/license and partial unique active assignedBus. |
| `Trip` | driverId, busId, routeId, status `scheduled\|started\|completed\|cancelled`, schedule/start/end, bookedSeats, currentLocation | Driver, Bus, Route refs; partial unique started trip per Driver and Bus; lookup indexes by Bus/status, Route/status, and status/schedule. Current location Point has timestamp. |
| `Booking` | passengerId, tripId, seatCount, farePerSeat/totalFare, status `confirmed\|cancelled\|completed`, bookingReference, origin/destination/distance/isEstimated | User and Trip refs; unique bookingReference; partial unique confirmed passenger+trip; passenger and trip lookup indexes. |
| `RouteMappingAudit` | busId, from/to Route IDs, per-Trip mapping records, companyChanged, adminId, confirmedAt | Bus, Route and Trip refs; records explicit Admin mapping history. |
| `FareRule`, `Area` | Corresponding schema files exist but are empty in this checkout. | No active API reference found in registered route/controller wiring. Any deployed use is unverified. |

Core operating relationship is Company → Route → Trip → physical Bus + Driver GPS. Route master import IDs remain external codes; a route code does not identify a vehicle.

## 3. Authentication and authorization

- `authMiddleware` accepts `Authorization: Bearer <JWT>` first, then `accessToken` cookie. It returns 401 for missing/invalid tokens and 500 if JWT configuration is absent.
- `adminMiddleware` requires role `admin`, otherwise 403.
- `companyOwnerMiddleware` resolves an active Company by `ownerUserId`; absence returns 403.
- Passenger active search and bookings additionally require role `user`; authenticated other roles receive 403.
- Company management and operational listing writes are scoped by the owner Company. Driver and trip start flows also check assignment/ownership in controller logic.
- Login issues a JWT and HttpOnly cookie. Logout clears the cookie but does not revoke an already issued bearer JWT. No refresh/revocation endpoint exists.
- Cookie settings are HttpOnly, SameSite Lax, and Secure only in production. Cross-origin clients need credentials enabled and matching CORS origin configuration; exact production behavior is not verifiable here.

## 4. Complete registered API reference

Unless called out as public, paths require `Authorization: Bearer …` or the auth cookie. Prefix shown is `/api/v1`; replace it if `BASE_URL` changes. Common error shape is `{ "success": false, "message": "…" }`; provider errors may also include `code`.

### Health and auth

| Method and URL | Access; request | Success response shape | Important errors / notes |
|---|---|---|---|
| `GET /` | Public; none | `200 {success:true,message:"Opekkha API is running"}` | No dependency status. |
| `GET /health` | Public; none | `200 {success:true,database:"connected"}` | Fixed response in code; not a verified health probe. |
| `POST /auth/email/validate` | Public; body `{email}` | `200 {success:true,valid:true,email}` | 400 invalid email. |
| `POST /auth/otp/send` | Public; body `{email}` | `200 {success:true,message:"Verification code sent"}` | 400 invalid; 409 already verified account; 429 cooldown; 503 mail not configured; 500 configuration/send error. Code is sent by email, never returned. |
| `POST /auth/otp/verify` | Public; `{email,otp}` six digits | `200 {success:true,message:"Email verified"}` or already verified | 400 invalid/expired; 429 after five wrong attempts; 500 Redis/config error. |
| `POST /auth/register` | Public; `{name,email,password}` | 201 with `{success,message,user:{id,name,email,emailVerified},next:{method,endpoint,body}}` | 400 required/validation; 409 duplicate email; 500 create failure. Minimum password length 8. |
| `POST /auth/login` | Public; `{email,password}` | 200 `{success:true,accessToken,user:{id,name,email,role}}`, sets cookie | 400 invalid input; 401 credentials; 403 email unverified; 500. |
| `POST /auth/logout` | Public; no body | 200 `{success:true,message:"Logged out successfully"}`, clears cookie | Does not revoke bearer token. |
| `POST /auth/google` | Public; `{idToken}` | Login response shape and cookie | 400 missing token; 401 invalid/unverified Google identity; 409 conflicting account; 503 not configured; 500. Requires `GOOGLE_CLIENT_ID`. |
| `GET /auth/me` | Authenticated; none | 200 `{success:true,user:{id,name,email,role}}` | 401 auth failure; 500 missing JWT config. |

### Companies

| Method and URL | Access; request | Success response shape | Errors / notes |
|---|---|---|---|
| `GET /companies` | Public; optional `page,limit,search` | 200 `{success:true,data:[…],pagination:{page,limit,total,pages}}` | List implementation filters/pagination are controller-defined; 500. |
| `GET /companies/:companyId` | Public; path ID | 200 `{success:true,data:company}` | 400 invalid ID; 404 not found; 500. |
| `GET /companies/admin` | Admin; optional filters/pagination | 200 `{success:true,data,pagination}` | 401/403; 500. |
| `GET /companies/admin/:companyId` | Admin; path ID | 200 `{success:true,data}` with Admin company overview | 400/404/500. |
| `GET /companies/mine` | Company owner | 200 `{success:true,data:company}` | 401/403/500. |
| `GET /companies/mine/overview` | Company owner | 200 `{success:true,data:{company,…counts}}` | 401/403/500. |
| `PATCH /companies/mine` | Company owner; editable Company fields | 200 `{success:true,data:company}` | 400 validation; 401/403/500. |
| `POST /companies` | Admin; Company fields | 201 `{success:true,data:company}` | 400 validation; 409 duplicate; 401/403/500. |
| `PATCH /companies/:companyId/owner` | Admin; owner assignment body per controller | 200 `{success:true,data:company}` | 400 invalid IDs; 404; 409 ownership conflict; 500. |
| `PATCH /companies/:companyId` | Admin; editable Company fields | 200 `{success:true,data:company}` | 400 validation; 404; 409 unique conflicts; 500. |
| `DELETE /companies/:companyId` | Admin; no body | 200 soft-deactivation response | 400/404/409/500. This is not a hard delete. |

### Route and Stop master, fare, geometry preview

| Method and URL | Access; request | Success response shape | Errors / notes |
|---|---|---|---|
| `GET /routes` | Public; `page,limit,search,geometryStatus` | 200 `{success:true,data:[Route],pagination:{…}}`; inactive routes omitted | 400 invalid geometryStatus; 500. |
| `GET /routes/stops` | Public; `page,limit,search,major=true\|false` | 200 `{success:true,data:[{stopCode,name,nameEn,isMajor,verificationStatus,verificationFlags,location?}],pagination}` | Location is included only if verified. 500. No Admin-only listing/reject API. |
| `GET /routes/:routeId` | Public; Mongo Route ID | 200 `{success:true,data:Route}` | 400 invalid ID; 404; 500. |
| `GET /routes/:routeId/stops` | Public; Mongo Route ID | 200 `{success:true,data:{routeId,routeNo,routeName,stops:[ordered embedded stops]}}` | 400/404/500. |
| `GET /routes/:routeId/path` | Public; Mongo Route ID | 200 `{success:true,data:{routeId,routeNo,routeName,path,segments,geometryStatus,…metadata}}`; invalid path normalized to null | 400/404/500. Coordinates use `[longitude,latitude]`. |
| `GET /routes/calculate-fare` | Public; required `routeNo,fromSlug,toSlug` | 200 `{success:true,message,data:{routeNo,routeName,direction,journey,distanceKm,perKmRate,minFare,fare}}` | 400 missing/same/invalid distance; 404 route/direction; 409 ambiguous matching routes; 500. This legacy fare handler requires per-stop distances. |
| `GET /routes/bus-routes/calculate-fare` | Public; same query/response as above | Same handler mounted at this additional path by `routes/busRoutes/index.js` | Duplicate/odd alias; frontend should use `/routes/calculate-fare` unless an existing client contract proves otherwise. |
| `POST /road-routes/preview` | Authenticated; `{coordinates:[[lng,lat],…],profile?}` | 200 `{success:true,data:<Barikoi route result>,source:"barikoi",resource:"RoadRoute"}` | Barikoi error status/code/message. It previews only; it does not persist geometry. |

### Admin Stop GPS and Route Master

| Method and URL | Access; request | Success response shape | Errors / constraints |
|---|---|---|---|
| `GET /admin/stop-gps/routes/:routeId/stop-gps-review` | Admin; path Route Mongo ID | 200 `{success:true,data:{route:{id,routeNo,routeName,from,to},candidateSource,stops:[{name,slug,order,distanceFromStart,location,locationStatus,locationSource,locationVerifiedBy,locationVerifiedAt,candidates:[…]}]}}` | Current controller only accepts one hard-coded legacy Route ID; otherwise 404. Candidates are unverified OSM suggestions. 500 file/read issue. |
| `PUT /admin/stop-gps/routes/:routeId/stops/:order/location` | Admin; body `{stopName,coordinates:[lng,lat],confirmVerified:true,replaceExisting?}` | 200 `{success:true,data:{routeId,stopName,order,location,locationStatus:"verified",source,verifiedBy,verifiedAt}}` | 400 invalid order/name/coords/no confirmation; 404 wrong Route; 409 ambiguous or existing location without explicit replacement/concurrent change; 500. Legacy embedded Route Stop coordinates only. |
| `PUT /admin/stop-gps/master-stops/:stopCode/location` | Admin; body `{coordinates:[lng,lat],source,confirm:true}` | 200 `{success:true,data:{stopCode,verificationStatus,location,source,verifiedBy,verifiedAt}}` | 400 invalid body; 404 not found or no longer pending; 500. One-way pending-to-verified operation. |
| `GET /admin/route-master/legacy-references` | Admin | 200 `{success:true,data:{routes:[{…route,buses:[…],trips:[…]}],summary:{legacyRoutes,buses,trips}}}` | 500. Routes identified as lacking routeCode. |
| `PUT /admin/route-master/buses/:busId/route-mapping` | Admin; body includes `{currentRouteId,targetRouteCode,confirm:true,confirmCompanyChange?,tripMappings:[{tripId,currentRouteId,targetRouteCode,confirm:true}]}` | 200 `{success:true,data:{busId,fromRouteId,toRouteId,companyChanged,tripMappings,…}}` | 400 malformed/incomplete confirmation; 404 target Route; 409 stale state, historical/started Trip, wrong source/target, or unconfirmed company change; 500; transaction-support error may also fail. Every associated Scheduled Trip needs an explicit mapping. Writes Bus/Trip and RouteMappingAudit transactionally. |
| `POST /admin/route-master/routes/:routeId/geometry/generate` | Admin; `{confirmRoadGeometry:true,perKmRate?,minFare?,confirmFarePolicy?}` | 200 `{success:true,data:{routeCode,geometryStatus:"complete",distanceStatus:"known",distanceKm,stopDistancesUpdated,fareStatus,farePolicySetInRequest}}` | 400 explicit confirmations/fare pair; 404 Route; 409 not imported or incomplete stop order/refs/unverified coordinates/concurrent update; 502 invalid/discontinuous provider result; Barikoi code/status; 500. Calls Barikoi and writes geometry, distance, stop distances and optional confirmed fare inputs. No separate fare endpoint. |

### Buses

| Method and URL | Access; request | Success response | Errors / notes |
|---|---|---|---|
| `GET /buses` | Admin; optional `page,limit,search,companyId,routeId,isActive` | 200 `{success:true,data:[Bus with Company/Route population],pagination}` | 400 invalid ID filter; 401/403/500. |
| `GET /buses/:busId` | Admin; path ID | 200 `{success:true,data:Bus}` with Company/Route summary | 400/404/500. |
| `POST /buses` | Admin; Bus fields `busName,busNumber,companyId,routeId,busType,capacity,registrationNumber,isActive` | 201 `{success:true,data:Bus}` | 400 refs/validation; 409 duplicate bus number/registration; 401/403/500. |
| `PATCH /buses/:busId` | Admin; editable Bus fields | 200 `{success:true,data:Bus}` | 400/404/409 duplicate or active-trip constraint/500. |
| `DELETE /buses/:busId` | Admin; no body | Soft deactivate/delete behavior in controller; returns success/data | 400/404/409 operational constraint/500. |
| `GET /buses/company` | Company owner; optional `includeInactive=true` | 200 `{success:true,data:[Bus]}` | 401/403/500. |
| `POST /buses/company` | Company owner; Bus fields (companyId/isActive ignored and assigned by backend) | 201 `{success:true,data:Bus}` | 400 validation/ref; 409 duplicate; 500. |
| `PATCH /buses/company/:busId` | Company owner; editable Bus fields | 200 `{success:true,data:Bus}` | 400/404/409 active Driver/Trip or duplicate constraints; 500. |
| `DELETE /buses/company/:busId` | Company owner; no body | 200 `{success:true,data:Bus,message:"Bus deactivated"}` | 400/404/409 active Driver/Trip; 500. |

### Drivers

| Method and URL | Access; request | Success response | Important errors / behavior |
|---|---|---|---|
| `GET /drivers/me` | Authenticated driver account | 200 `{success:true,data:profile}` | 403 if not driver profile; 500. |
| `PATCH /drivers/me` | Authenticated; profile-edit fields | 200 `{success:true,data:profile}` | 400 validation; 404/500. |
| `GET /drivers/eligibility?busId=…` | Admin | 200 `{success:true,data:{bus,company,eligibleCount,drivers:[{…,eligible,reasons}]}}` | 400 missing/bad busId; 404 bus; 401/403/500. Diagnostic only. |
| `POST /drivers/migrate-missing-companies` | Admin; dry-run/apply fields per controller | 200 migration diagnostic/update report | 400/409/500. Operational migration route; frontend should not expose casually. |
| `GET /drivers/company/users?search=…` | Company owner | 200 `{success:true,data:[eligible users]}` | 400 query; 401/403/500. |
| `GET /drivers/company` | Company owner; filters/pagination | 200 `{success:true,data,pagination?}` | 400/500. |
| `POST /drivers/company` | Company owner; userId, licenseNumber, phone | 201 `{success:true,data:Driver}` | 400 selected user invalid; 409 duplicate profile/license; 500. |
| `PATCH /drivers/company/:driverId` | Company owner; licenseNumber/phone | 200 `{success:true,data:Driver}` | 400/404/409 license/500. |
| `DELETE /drivers/company/:driverId` | Company owner | 200 `{success:true,data:Driver,message:"Driver deactivated"}` | 400/404/409 started trip/500. |
| `PATCH /drivers/company/:driverId/assignment` | Company owner; `{busId}` | 200 `{success:true,data:Driver}` | 400 missing; 404; 409 assigned/started trip; 500. |
| `DELETE /drivers/company/:driverId/assignment` | Company owner | 200 `{success:true,data:Driver}` | 400/404/409 started trip/500. |
| `GET /drivers` | Admin; pagination/search/status filters | 200 `{success:true,data,pagination}` | 400/500. |
| `POST /drivers` | Admin; driver fields incl. userId/companyId | 201 `{success:true,data:Driver}` | 400/409 duplicate; 500. |
| `GET /drivers/:driverId` | Admin | 200 `{success:true,data:Driver}` | 400/404/500. |
| `PATCH /drivers/:driverId` | Admin; editable driver fields | 200 `{success:true,data:Driver}` | 400/404/409/500. |
| `DELETE /drivers/:driverId` | Admin; soft deactivation | 200 success/data | 400/404/409 started trip/500. |
| `PATCH /drivers/:driverId/assignment` | Admin; `{busId}` | 200 success/data | 400/404/409 unique active Driver per Bus or started trip; 500. |
| `DELETE /drivers/:driverId/assignment` | Admin | 200 success/data | 400/404/409 started trip; 500. |

The controller has additional ownership, Driver verification and assignment checks; frontend must surface the returned 400/403/404/409 messages instead of treating any non-2xx response as empty data.

### Trips and passenger search

| Method and URL | Access; request | Success response | Errors / notes |
|---|---|---|---|
| `GET /trips/search` | Authenticated; required `origin,destination`; optional `routeId,routeNo,companyId,busType,departureFrom,departureTo,page,limit` | 200 `{success:true,data:[{trip,bus,route,driver,availableSeats,fare?}],pagination}` | 400 query/ID/date; no results is 200 empty; 500. Route stop resolution requires unique ordered names/slug/code. |
| `GET /trips/search/active` | Authenticated passenger (`user`); required numeric `latitude,longitude,destinationLatitude,destinationLongitude` | 200 `{success:true,data:[{trip,bus,company,route,currentLocation,boardingStop,destinationStop,availableSeats,fare,passengerToBusDistanceMeters,matching}],gpsFreshnessThresholdMs}` | 400 invalid coords; 403 non-passenger; 422 if active Trips exist but geometry not reliably matchable; 500. Only started, assigned, active Bus/Company/verified Driver with fresh GPS and complete usable geometry match. |
| `GET /trips/:tripId/passenger-details` | Authenticated; optional `origin,destination` | 200 `{success:true,data:{trip,availableSeats,fare?,fareStatus?}}` | 400 invalid route order; 404 not bookable; 500. |
| `GET /trips` | Authenticated Admin or Driver; `status,busId,routeId,page,limit` | 200 `{success:true,data,pagination}`; Admin may filter across records, Driver is scoped to own Driver profile | 400 invalid status/ID; 403 if non-Admin lacks Driver profile; 500. Company owners use `/trips/company`. |
| `GET /trips/company` | Company owner; filters/pagination | 200 `{success:true,data,pagination}` | 401/403/400/500. |
| `POST /trips/company` | Company owner; `{busId,driverId,scheduledAt}` | 201 `{success:true,data:Trip}` | 400 invalid schedule/IDs; 404 eligibility; 409 conflict; 500. Route is derived from Bus. |
| `PATCH /trips/company/:tripId/cancel` | Company owner | success/data | 400/404/409; affects booking closure per controller. |
| `POST /trips` | Admin; `{busId,driverId,scheduledAt}` | 201 `{success:true,data:Trip}` | 400/404/409/500. |
| `GET /trips/:tripId` | Authenticated, ownership/admin access checked in controller | 200 `{success:true,data:Trip}` | 400/404/403/500. |
| `PATCH /trips/:tripId/start` | Authenticated Driver/authorized actor; no required body | 200 success/data Trip | 400/403/404/409/500; assignment, status and schedule rules enforced. |
| `PATCH /trips/:tripId/complete` | Authenticated authorized actor | 200 success/data Trip | 400/403/404/409/500; closes bookings as implemented. |
| `PATCH /trips/:tripId/cancel` | Authenticated authorized actor | 200 success/data Trip | 400/403/404/409/500. |
| `PATCH /trips/:tripId/location` | Authenticated assigned verified active Driver; `{latitude,longitude,timestamp?}` | 200 `{success:true,data:{tripId,currentLocation:{type:"Point",coordinates:[lng,lat],timestamp}}}` | 400 invalid/out-of-range/stale/future timestamp; 403 no verified profile or not assigned started Trip; 409 trip ended or newer point already stored; 500. Successful update broadcasts `tracking:location`. |

Trip search response pagination is capped at 100 items; default page 1, limit 20. Fare can be omitted with `fareStatus:"unavailable_route_distance_not_verified"`. Master imported routes with unknown distance or without approved route fare settings do not have a calculated fare.

### Bookings

| Method and URL | Access; request | Success response | Errors / notes |
|---|---|---|---|
| `POST /bookings` | Authenticated passenger; `{tripId,seatCount,origin,destination}` | 201 `{success:true,data:Booking,fare:{farePerSeat,totalFare,distanceKm,isEstimated}}` | 400 validation/route order; 403 role; 404/409 unavailable/full/already booked; 503 transaction unsupported; 500. Seat count 1–20. |
| `GET /bookings` | Authenticated; `page,limit,status`; passenger sees own records, Admin behavior per controller | 200 `{success:true,data:[Booking with Trip/Bus/Route],pagination}` | 400 filter; 403; 500. |
| `GET /bookings/:bookingId` | Authenticated, passenger ownership/Admin check | 200 `{success:true,data:Booking}` | 400/403/404/500. |
| `PATCH /bookings/:bookingId/cancel` | Authenticated, ownership/Admin check | 200 `{success:true,data:Booking}` | 400/403/404/409/503 transaction unavailable/500. Cancellation adjusts scheduled Trip booked seats transactionally. |

Booking uses `fareForJourney`; no payment provider/charge endpoint is registered. Fare is a recorded booking value, not a payment confirmation.

### REST tracking and locations

| Method and URL | Access; request | Success response | Errors / notes |
|---|---|---|---|
| `GET /tracking/bus/:busId` | Authenticated; Admin, assigned Driver, or eligible passenger access | 200 `{success:true,data:{_id,busId,routeId,startTime,bus?,currentLocation,gpsAgeMs,freshness,gpsFreshnessThresholdMs,…}}` | 400 invalid ID; 403 unauthorized; 404 no started Trip; 500. Response can identify stale/unavailable current GPS. |
| `GET /tracking/route/:routeId` | Authenticated; visibility filtered per Trip | 200 `{success:true,data:[trackingView,…]}` | 400 invalid ID; 500. Multiple active Buses supported. |
| `GET /tracking/company` | Company owner | 200 `{success:true,data:[trackingView,…]}` | 400 invalid filter; 401/403/500. |
| `GET /locations/search?q=…` | Authenticated; nonempty q, max 200 | 200 `{success:true,data:{places:[…],sessionId?}}` | Barikoi 400/404/502/503/504 with `{success:false,code,message}`. |
| `GET /locations/autocomplete?q=…` | Authenticated; q plus optional district/city/area/thana/sub_district/union/type/bbox/bangla/lat/lng/country_code | 200 `{success:true,data:{places:[{id,placeCode,name,address,city,district,location:{type:"Point",coordinates:[lng,lat]},…}]}}` | 400 invalid filter/coordinate pairing; Barikoi statuses. Provider optional fields may be absent. |
| `GET /locations/details?placeCode=…&sessionId=…` | Authenticated | 200 `{success:true,data:{place:{placeCode,location,…normalized fields}}}` | 400 missing; 404 provider place; 502/503/504. |
| `GET /locations/reverse-geocode?longitude=…&latitude=…` | Authenticated | 200 `{success:true,data:<normalized place/address>}` | 400 invalid coords; provider statuses. |

Location APIs require auth even for address search. GeoJSON order is always longitude first. Provider availability, credentials and exact optional fields cannot be verified offline.

## 5. MasterStop Admin workflow

### Schema and available actions

`MasterStop` stores `stopCode`, Bangla/English names, Point coordinates, `verificationStatus` (`pending` or `verified`), `verificationFlags`, `source`, `verifiedBy`, and `verifiedAt`. It does **not** have `reviewedBy`, `reviewedAt`, `rejectionReason`, a rejected status, or a correction history.

The exact supported Admin write is:

```http
PUT /api/v1/admin/stop-gps/master-stops/{stopCode}/location
Authorization: Bearer <admin JWT>
Content-Type: application/json
```

```json
{
  "coordinates": [90.366, 23.8105],
  "source": "<review source text>",
  "confirm": true
}
```

Response is `{success:true,data:{stopCode,verificationStatus:"verified",location:{type:"Point",coordinates:[lng,lat]},source,verifiedBy,verifiedAt}}`. Code accepts only valid longitude/latitude ranges, requires explicit confirmation and nonempty source, and only finds a Stop whose status is pending. A second call to an already verified Stop returns 404. The controller does not implement an edit/correction path for a verified Stop, rejection action, reason, or review event log.

`GET /api/v1/routes/stops` is public and paginated/filterable by name/code/major status. It returns `verificationStatus` and flags; it includes `location` only for verified Stops. It is not a full Admin review API and has no pending-only filter or audit metadata.

### Duplicate coordinates and route-local GPS

MasterStop schema has no unique-coordinate constraint and the Admin verifier does not check coordinate duplication. Duplicate coordinates are not merged, flagged, or rejected by this endpoint. Dataset flags are data warnings, not a guarantee that duplicate values are resolved.

Separate legacy route-local endpoints `/admin/stop-gps/routes/:routeId/stop-gps-review` and `/admin/stop-gps/routes/:routeId/stops/:order/location` work only for a hard-coded Route ID. They use an existing OSM GeoJSON file for suggestions and write coordinates to embedded Route Stops; they do not edit MasterStop. Verify the target constant and availability of the local GeoJSON before building any UI around that legacy workflow.

### Backend requirements for a complete Admin UI

Do not call undocumented endpoints. Backend additions would be required for pending/rejected queue filters, reject with reason, verified coordinate correction/re-verification, duplicate-coordinate warning lookup, and an immutable review history if those actions are required. Existing UI can list Stops through `/routes/stops` and verify a pending Stop with the exact PUT above.

## 6. Route Master workflow

1. List candidate legacy Route references with `GET /admin/route-master/legacy-references`.
2. Admin explicitly maps a Bus and every associated **Scheduled** Trip through `PUT /admin/route-master/buses/:busId/route-mapping`. It checks stale source IDs, active imported target by routeCode, all Trip confirmations, and explicit Company-change confirmation; it records `RouteMappingAudit`. Started and historical Trips are rejected for this workflow.
3. Stops must already be independently verified before geometry generation.
4. `POST /admin/route-master/routes/:routeId/geometry/generate` invokes Barikoi for each consecutive ordered Stop pair, checks LineString coordinate ranges and segment continuity, then stores distance, geometry metadata and per-stop distance. Fare input pair is optional, but if either rate is supplied then both must be supplied with `confirmFarePolicy:true`; any geometry write requires `confirmRoadGeometry:true`.
5. `GET /routes/:routeId/path` and `GET /routes/:routeId` expose saved geometry and status. No separate `PUT fare-policy` API exists.

Geometry generation is a mutating, external-provider call and should be clearly separated in the Admin UI from preview (`POST /road-routes/preview`, which does not save). Generated route result is road-following only when Barikoi returns valid road segments. Failed/incomplete responses should stay visibly unavailable; do not draw straight lines between Stops as route geometry.

## 7. Passenger journey and booking workflow

1. Register, send and verify OTP, then login; restore via `/auth/me`.
2. Search route/Stop catalog with `/routes` and `/routes/stops`. The route list provides active Route variants and status; Stop catalog hides unverified locations.
3. For scheduled service search, call `GET /trips/search?origin=…&destination=…`. Origin and destination may be stop name, English name, slug, code or route endpoints. Both must resolve uniquely and in forward order. Only future scheduled Trips with active Bus/Company, verified assigned Driver, and available seats are returned.
4. For current service discovery, call `/trips/search/active` with passenger and destination coordinates. Only started eligible Trips with fresh GPS, usable complete road geometry and verified embedded stop coordinates can match. It returns board/destination stops, distance and fare; it can return 422 when active service exists but geometry cannot be matched safely.
5. Inspect `/trips/:tripId/passenger-details`, then create a booking with `/bookings`. The API accepts stop labels for origin/destination, seat count 1–20, and Trip ID. Confirmed booking uniqueness per passenger+Trip is enforced; payment processing is outside this backend.
6. To view a bus, fetch `/tracking/bus/:busId` or `/tracking/route/:routeId`, then subscribe to the Trip Socket.IO room. REST tracking is available as refresh/reconnect fallback.

Fare calculation is `max(ceil(distanceKm * perKmRate), minFare)`. `fareForJourney` refuses unknown distance and imported routeCodes without explicit fare policy. For legacy routes it can fall back to `DEFAULT_FARE_PER_KM` (default 5) and `DEFAULT_MIN_FARE` (default 10), marking fare estimated. Do not hardcode a fare in the frontend.

## 8. Driver and live tracking workflow

Driver starts a Trip via `PATCH /trips/:tripId/start`, then sends each GPS point to `PATCH /trips/:tripId/location` with numeric latitude/longitude and optional timestamp. Backend validates ranges, accepts timestamps no older than freshness threshold and no more than 30 seconds in the future, and only persists newer timestamps for the assigned Driver/Bus started Trip. It saves GeoJSON `[longitude,latitude]` and broadcasts on successful update.

Default freshness threshold is 120 seconds, configurable by positive `GPS_FRESHNESS_SECONDS`. Active discovery and `isEligibleLiveTrip` exclude stale/missing/invalid GPS, inactive Bus/Company/Driver, unverified Driver, assignment mismatch, and Bus/Trip route mismatch. Scheduled search does not require current GPS. REST snapshots include GPS freshness metadata; Socket event update payload includes current point and timestamp.

## 9. Socket.IO integration contract

- Socket server attaches to the same HTTP origin/port as Express. CORS uses `CLIENT_URL || true`, credentials enabled.
- Handshake authentication accepts `auth: {token}`, `Authorization: Bearer …`, or the `accessToken` cookie. Invalid/missing token fails connection with an authentication error. User role is loaded from MongoDB.
- `tracking:subscribe:trip` request: `{tripId}` plus ack callback. Trip must be started. Admin can subscribe; passenger role requires eligible live Trip or assigned verified Driver. Ack success: `{success:true,room,tripId,currentLocation|null,gpsAgeMs,freshness,gpsFreshnessThresholdMs}`. Error ack uses `{success:false,message}`.
- `tracking:unsubscribe:trip` request `{tripId}` plus ack. Ack `{success:true}`; invalid ID `{success:false,message:"A valid tripId is required"}`.
- `tracking:location` event: `{tripId,busId,routeId,coordinates:[lng,lat],longitude,latitude,timestamp}`. Emitted to `tracking:trip:<tripId>` only after successful GPS REST update.
- `tracking:trip-ended` event: `{tripId,busId,routeId,status,endTime}`. Emitted when Trip completion/cancellation helper is invoked; room members are then removed from that room.
- Socket implementation has no client reconnect policy or GPS sampling interval; the frontend must own listener cleanup, resubscription and REST fallback. A disconnect ends room membership. Never use the static `live-buses.json` sample as GPS data.

## 10. Frontend API mismatches and missing features

### Frontend evidence limits

Search for `api.js`, RTK Query definitions and React source returned no passenger/admin frontend files in this checkout. `FRONTEND_INTEGRATION_GUIDE.md` contains examples, not a verifiable frontend implementation. Therefore the following cannot be confirmed: actual API base URL, all endpoint declarations/hooks, component usage, cache tags/invalidation, credential settings, request/response parsing, socket event handlers, marker lifecycle, and UI states.

### Confirmed backend issues or integration traps

| Priority | Finding | Impact / frontend handling |
|---|---|---|
| Critical | No frontend code to compare | Do not claim any endpoint integrated or unused. Obtain the separate frontend checkout for a file-by-file gap audit. |
| High | MasterStop verification lacks reject/correct/re-review APIs and review fields | Admin UI can only verify pending stops once. Do not display reject/edit actions until backend support exists. |
| High | Passenger active matching requires complete geometry, route stop distances and verified embedded stop locations | Most unready routes fail matching; show 422/unavailable state, not a fabricated polyline. |
| High | Imported route fare requires explicit configured route policy | Treat omitted fare as unavailable; do not use frontend-calculated values. |
| Medium | `/routes/bus-routes/calculate-fare` is an additional alias, while canonical registered path is `/routes/calculate-fare` | Use canonical path; confirm old API consumers before removing alias. |
| Medium | `GET /health` reports a constant database-connected string | Do not use it as frontend readiness proof for Redis, SMTP, Barikoi or DB reachability. |
| Medium | Legacy embedded-stop GPS admin routes target one hard-coded Route | Do not generalize this API for master Stops or other routes. |
| Medium | Driver update response has only Trip ID and currentLocation; Bus identity/ETA/next Stop are not in the GPS event | Join through Trip/Bus/Route snapshot; derive only values supported by verified route data. |

No RTK Query cache mismatch can be confirmed without the real `api.js`. No frontend Socket.IO gap can be stated as a fact without client source.

## 11. Frontend implementation recommendations

1. Create one RTK Query base API with `baseUrl = VITE_API_BASE_URL`, `credentials: "include"` for cookie auth, optional bearer header, and centralized handling for `{success:false,message}`. Never place backend secrets in browser variables.
2. Model Mongo IDs separately from external `routeCode` and `stopCode`. Request route path/tracking by Mongo IDs; use external codes for data labels and stop references.
3. Build Stop/Route pickers from `/routes/stops` and `/routes`; preserve `verificationStatus`, `verificationFlags`, `geometryStatus`, `distanceStatus`, and fare availability in view models.
4. Implement passenger search as separate scheduled and active queries. Debounce optional text search, validate required input client-side, but treat backend validation as authoritative. Provide loading, empty, 400/422, auth-expired and retry states.
5. For map, draw only returned valid `LineString`/segments with complete geometry. Use verified GPS, stable marker key based on Bus/Trip identity, update existing marker on `tracking:location`, and remove/unsubscribe listeners on unmount/trip end.
6. On Socket reconnect, re-authenticate and re-subscribe to the selected Trip, then refresh the REST tracking snapshot. If GPS freshness becomes stale, show stale/offline state and stop implying real-time movement.
7. Booking UI must use server returned fare and available seat count; disable submit while pending, handle duplicate-booking and transaction-unavailable 409/503 responses, and show booking state separate from payment.
8. Admin screens should keep high-risk actions explicit: Stop verification confirmation, route geometry confirmation, optional approved fare inputs, and mapping confirmation for every Scheduled Trip. Show the exact data returned by validation errors.
9. Do not implement Reject or verified Stop correction UI until a backend workflow exists. Request a backend contract with status/reason/audit behavior first.

## 12. Prioritized implementation checklist

### P0 — establish real contracts

- [ ] Provide the passenger/admin frontend checkout and locate its RTK Query API and all components.
- [ ] Compare actual endpoint paths, methods, params, bodies, response parsing and hooks against this backend table.
- [ ] Confirm deployed `BASE_URL`, CORS origin, cookie/bearer approach, socket origin and environment.

### P1 — passenger search and tracking

- [ ] Integrate verified Stop and active Route catalogs with external IDs preserved.
- [ ] Add scheduled search and active search as distinct UI workflows; render fare unavailable and 422 geometry states.
- [ ] Add REST tracking snapshot plus authenticated trip subscribe/unsubscribe, listener cleanup, reconnect resubscription and trip-ended behavior.
- [ ] Reuse one map marker per actual Bus/Trip; draw only valid stored route geometry.

### P1 — Admin MasterStop completeness

- [ ] Backend team to define reject, correction and re-verification behavior, including review fields/audit history and duplicate-coordinate policy.
- [ ] Until available, expose only list and pending-to-verified action using the documented APIs.

### P2 — booking and company operations

- [ ] Connect passenger details, booking create/list/detail/cancel, including seats/fare and transaction errors.
- [ ] Integrate owner/admin Company, Bus, Driver and Trip views with role-scoped routes and server pagination.
- [ ] Confirm company-owner and Driver routes used by admin/company portal are actually present in the frontend.

### P2 — Route Master operations

- [ ] Add Admin legacy mapping review with per-Bus/per-Scheduled-Trip explicit confirmation and Company-change confirmation.
- [ ] Add Stop GPS review only for the currently supported legacy Route; do not present it as master Stop management.
- [ ] Add Route geometry generation only after the Stops are verified; require explicit geometry confirmation and clearly approved fare values.
- [ ] Query geometry/path endpoint after generation and invalidate Route/Stop RTK cache entries.

### P3 — contract quality

- [ ] Add frontend response contract tests using representative backend examples.
- [ ] Set RTK tags/invalidation after mutations: session, Company/Bus/Driver/Trip, Booking, MasterStop, Route geometry.
- [ ] Verify loading/empty/error/offline states and accessibility with a real backend environment; source inspection alone cannot verify runtime behavior.

## Unverified from source-only audit

- The frontend itself, RTK Query endpoint list and hook usage.
- Production environment values, deployment origins, cookie behavior in the deployed browser, Redis/SMTP/Barikoi service availability, and Google OAuth audience configuration.
- Actual map provider/rendering implementation and marker cleanup behavior.
- Whether deployed database data currently has complete route geometry/verified coordinates; no database read was performed.
- Runtime provider response shape beyond the Barikoi normalization code.

