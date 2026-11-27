## Backend পরিচিতি

- Node.js ও Express 5 দিয়ে HTTP API তৈরি; MongoDB-তে Mongoose দিয়ে data সংরক্ষণ।
- API-এর default prefix `/api/v1`; port default `8000`। `index.js` CORS, JSON body, cookie parsing, MongoDB connection ও Socket.IO server চালু করে।
- CommonJS module structure: `routes/` request routing, `controller/` business logic, `model/` database schema, `middlewares/` access/validation, `utils/` shared calculations/services।
- Socket.IO একই HTTP server-এ live bus tracking event সরবরাহ করে। Redis OTP flow-তে ব্যবহৃত হয়; Redis helper/dependency থাকলেও passenger journey endpoint-গুলোর data store হিসেবে ব্যবহার হয় না।

## Implement করা প্রধান কাজ

### ১. Authentication ও account

- Email/password registration, email validation এবং OTP পাঠানো/যাচাই। OTP Redis-এ সাময়িকভাবে রাখা, মেয়াদ ৫ মিনিট, resend cooldown ৬০ সেকেন্ড এবং ভুল code attempt সীমিত।
- Password bcrypt দিয়ে hash হয়। Email verify না হলে password login করা যায় না।
- Google ID token যাচাই করে login/registration flow আছে।
- JWT Bearer token এবং `accessToken` HttpOnly cookie—দুইভাবেই REST authentication করা যায়। `/auth/me` বর্তমান user দেয়; logout cookie পরিষ্কার করে।
- User role `user` বা `admin`; driver আলাদা user role নয়, user-এর সঙ্গে Driver profile যুক্ত। Company owner-কে সক্রিয় BusCompany-এর ownership দিয়ে শনাক্ত করা হয়।

### ২. Company, bus ও driver management

- Admin company তৈরি, দেখা, edit, deactivate/delete এবং company owner নির্ধারণ করতে পারে। Public company listing/detail route-ও আছে।
- Company owner নিজের company profile, overview, bus, driver ও company trip পরিচালনা করতে পারে; ownership middleware দিয়ে scope যাচাই হয়।
- Admin bus/driver তৈরি, দেখা, edit, assignment এবং deactivate/delete করতে পারে।
- Driver eligibility, bus assignment/unassignment, driver self-profile এবং driver-company migration-এর endpoint রয়েছে।
- Schema-তে bus number/registration, driver license/user, company owner এবং active bus assignment-এর মতো uniqueness/index rule আছে। কিছু schema-তে auto index বন্ধ; operational index script আছে।

### ৩. Route, stop, fare ও route master

- Route list/detail, route-এর ordered stop, route path/segments এবং route অনুযায়ী fare API আছে।
- Stop-এ order, route-এর শুরু থেকে distance এবং ঐচ্ছিক GeoJSON coordinate রাখা হয়। Coordinate order `[longitude, latitude]`। Verification status/source/reviewer metadata দিয়ে stop coordinate-এর যাচাই অবস্থা রাখা যায়।
- Fare journey-তে origin ও destination-এর forward stop order এবং দূরত্ব ব্যবহার করে; route rate/minimum থাকলে তা, না থাকলে default rate/minimum প্রয়োগ হয়।
- Admin stop-GPS review/update এবং route-master workflow-এ legacy bus/trip route reference দেখা, route mapping করা ও geometry generate করার endpoint রয়েছে।
- Dhaka route master data migration ও OSM/geometry processing-এর script/documentation আছে। নতুন/অসম্পূর্ণ master data-র stop coordinate বা road geometry নিশ্চিত ধরে নেওয়া যাবে না।

### ৪. Trip lifecycle ও passenger search

- Admin এবং company owner trip schedule করতে পারে। Trip তৈরিতে bus, route, driver, driver-এর verification/assignment, company scope এবং ভবিষ্যৎ schedule যাচাই হয়।
- Driver নিজের নির্ধারিত trip শুরু করতে পারে; trip complete/cancel করার endpoint আছে। Trip state: `scheduled`, `started`, `completed`, `cancelled`।
- Scheduled trip search route stop, সময়, company, bus type ও pagination filter সমর্থন করে। Passenger trip detail-এ available seat ও journey fare দেওয়া হয়।
- Active bus search passenger-এর বর্তমান অবস্থান ও destination coordinate নিয়ে fresh GPS-সহ started trip খোঁজে। এটি complete route geometry, verified stop coordinate, সঠিক stop order, bus-এর route-এর কাছে থাকা এবং GPS freshness-এর ওপর নির্ভরশীল। Geometry অস্পষ্ট হলে matching fail-closed হয়।

### ৫. Booking ও fare

- Authenticated passenger scheduled trip-এ seat book, নিজের/admin booking list/detail দেখা এবং confirmed booking cancel করতে পারে।
- Seat availability, route stop order ও fare যাচাই হয়; booking-এ fare snapshot/reference সংরক্ষণ করা হয়। Booking create/cancel এবং booked-seat update transaction-এ চলে, তাই MongoDB transaction support প্রয়োজন।
- Booking endpoint বর্তমানে scheduled trip-এর জন্য; active search-এ দেখা started bus-কে booking endpoint দিয়ে বুক করা যায় না।

### ৬. GPS, tracking ও Socket.IO

- Assigned, active, verified driver নিজের started trip-এ latitude/longitude update করে। Out-of-order, অতিরিক্ত পুরোনো বা অগ্রহণযোগ্য future timestamp প্রত্যাখ্যান হয়।
- GPS `GPS_FRESHNESS_SECONDS` অনুযায়ী fresh/stale নির্ধারণ হয়; default ১২০ সেকেন্ড এবং future skew সর্বোচ্চ ৩০ সেকেন্ড। Stored GeoJSON coordinate `[longitude, latitude]`।
- REST tracking-এ bus, route ও company tracking view আছে। Passenger tracking-এর জন্য eligible trip ও fresh GPS policy প্রয়োগ হয়; admin/company/assigned driver-এর কিছু view stale অবস্থান freshness metadata-সহ দেখতে পারে।
- Socket handshake JWT/cookie দিয়ে authenticated হয়; trip access ও subscriber authorization যাচাই হয়। Location update ও trip-ended event client-কে live update দেয়; tracking channel subscribe/unsubscribe করা যায়।

### ৭. Location ও road route service

- Authenticated location search, autocomplete, place details ও reverse geocoding Barikoi service দিয়ে করা হয়। Provider error/timeout/configuration error সামলানোর utility আছে।
- Authenticated road-route preview endpoint আছে। Barikoi API key ছাড়া Barikoi-নির্ভর location endpoint কাজ করবে না।

### ৮. Data model

মূল Mongoose model: User, BusCompany, Bus, Driver, BusRoute/Stop, Trip, Booking, Area এবং FareRule। Model-গুলোর মধ্যে user-company-bus-driver-route-trip-booking reference আছে। Trip/booking/bus-এ query ও concurrency-র জন্য index সংজ্ঞায়িত; deployed DB-তে প্রয়োজনীয় index তৈরি হয়েছে কিনা আলাদাভাবে নিশ্চিত করতে হবে।

## প্রধান API group

সব API path default-এ `/api/v1` দিয়ে শুরু হয়।

| Group | Base path | কাজ |
|---|---|---|
| Auth | `/auth` | Register, OTP, login, Google login, logout, current user |
| Routes | `/routes` | Route/stop/path দেখা, fare calculation |
| Companies | `/companies` | Public listing এবং admin/company-owner management |
| Buses | `/buses` | Admin ও company bus management |
| Drivers | `/drivers` | Admin/company driver management, profile ও assignment |
| Trips | `/trips` | Trip lifecycle, scheduled/active search, GPS update |
| Bookings | `/bookings` | Booking create/list/detail/cancel |
| Tracking | `/tracking` | Bus/route/company tracking REST view |
| Locations | `/locations` | Barikoi search/autocomplete/details/reverse geocode |
| Road routes | `/road-routes` | Road route preview |
| Admin stop GPS | `/admin/stop-gps` | Stop coordinate review ও update |
| Admin route master | `/admin/route-master` | Legacy mapping ও geometry workflow |
| Admin users | `/admin/users` | User administration |

Route-level authentication/role permission endpoint অনুযায়ী ভিন্ন। নির্দিষ্ট request/response এবং status code architecture report-এ আছে।

## চালানো ও প্রয়োজনীয় configuration

Node.js dependency install করার পর `.env.example` দেখে `.env` তৈরি করে local development-এ `npm run dev` এবং সাধারণ run-এ `npm start` ব্যবহার করা যায়। Default API: `http://localhost:8000/api/v1`।

প্রধান environment variable: `DB_URL`, ঐচ্ছিক `DB_NAME`, `PORT`, `BASE_URL`, `CLIENT_URL`, `JWT_ACCESS_SECRET` (বা `JWT_SECRET`), OTP-এর জন্য `REDIS_URL` ও `OTP_HASH_SECRET`, email-এর জন্য `SMTP_*`, Google auth-এর client ID, Barikoi-এর `BARIKOI_API_KEY`, এবং ঐচ্ছিক `DEFAULT_FARE_PER_KM`, `DEFAULT_MIN_FARE`, `GPS_FRESHNESS_SECONDS`। 

## Data, scripts ও test

- `seeds/data/`-এ route, stop ও sample live-bus JSON আছে; sample live bus বাস্তব GPS feed নয়।
- `seeds/allBusRoute.js` এবং `scripts/`-এ Dhaka master migration, route geometry/path import/generation, stop geocoding/OSM matching, verified coordinate apply এবং operational index setup-এর script রয়েছে। Migration চালানোর আগে সংশ্লিষ্ট script ও [docs/DHAKA_MASTER_MIGRATION.md](docs/DHAKA_MASTER_MIGRATION.md) দেখে নিতে হবে।
- `tests/`-এ Node built-in test runner দিয়ে auth, trip, booking, route, tracking, company/bus/driver ও data workflow-এর automated test আছে। চালানোর command: `npm test`। এই README তৈরির সময় test চালানো হয়নি।

## জানা সীমাবদ্ধতা

- Active trip matching-এর জন্য route geometry সম্পূর্ণ এবং stop coordinate verified হওয়া দরকার; master data অসম্পূর্ণ হলে ফলাফল না পাওয়া প্রত্যাশিত।
- `/health` বর্তমানে database connection live যাচাই না করেই `database: "connected"` দেখায়।
- Logout cookie মুছে, কিন্তু ইতোমধ্যে issue করা bearer JWT revoke/denylist করে না।
- Scheduled search response-এ driver contact field অন্তর্ভুক্ত—frontend-এ প্রদর্শনের আগে access/privacy প্রয়োজন যাচাই করা উচিত।
- Booking transaction-এর জন্য MongoDB replica set/transaction-capable deployment দরকার।
- Redis, SMTP, Google auth ও Barikoi-এর live configuration এবং production-এ database index/deployment

## সম্পর্কিত নথি

- [Backend architecture ও API implementation report](BACKEND_ARCHITECTURE_REPORT.md)
- [Frontend integration guide](FRONTEND_INTEGRATION_GUIDE.md)
- [Admin route master workflow](docs/ADMIN_ROUTE_MASTER_WORKFLOWS.md)
- [Dhaka master data migration](docs/DHAKA_MASTER_MIGRATION.md)
- [Postman collection ব্যবহার](postman/README.md)
