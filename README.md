# Opekkha Frontend

Opekkha হলো বাস যাত্রার তথ্য খোঁজা, ট্রিপ ও বুকিং দেখা এবং প্রশাসনিকভাবে বাস-রুট-স্টপের তথ্য পরিচালনার frontend application। এটি React, Vite, Redux Toolkit Query এবং Tailwind CSS দিয়ে তৈরি। এই repository-তে শুধু frontend আছে; API ও business data backend থেকে আসে।

## ফিচারসমূহ

### যাত্রী

- নাম, ইমেইল ও পাসওয়ার্ড দিয়ে account তৈরি এবং ইমেইল OTP পাঠানো ও যাচাই।
- Login, logout এবং পেজ refresh-এর পর আগের session restore।
- লোকেশন autocomplete, location search এবং place details থেকে origin/destination খোঁজা।
- সক্রিয় ও scheduled trip খোঁজা এবং trip, route, ordered stops ও fare-এর তথ্য দেখা।
- বুকিং তৈরি, নিজের booking তালিকা দেখা এবং উপযুক্ত booking বাতিল করা।
- Trip tracking পেজে bus-এর অবস্থান, route map ও stop-সংক্রান্ত তথ্য দেখা; live update-এর জন্য Socket.IO ব্যবহার।

### প্রশাসক

- Dashboard-এ booking, user, company, bus, driver ও trip-এর backend-প্রদত্ত মোট সংখ্যা এবং প্রশাসনিক module-এ যাওয়ার link।
- User খোঁজা ও role পরিবর্তন।
- Company তৈরি/সম্পাদনা, owner assign এবং deactivate।
- Bus ও driver record পরিচালনা; driver যাচাই, bus assign/unassign এবং deactivate।
- Trip schedule, details, complete ও cancel।
- Route, route stops এবং geometry দেখা; legacy bus-route mapping ও route geometry generation-এর administrative tools।
- Stop GPS review এবং MasterStop verification। MasterStop যাচাইয়ের আগে pending Stop নির্বাচন, longitude/latitude ক্রমে coordinate ও source দেওয়া এবং confirmation দিতে হয়।
- REST snapshot এবং Socket.IO-ভিত্তিক live tracking।

### Authentication ও API যোগাযোগ

- API request `src/services/api.js`-এর Redux Toolkit Query service দিয়ে পাঠানো হয়।
- Login response-এর `accessToken` Redux auth state ও `opekkha_access_token` local storage-এ একসঙ্গে রাখা হয়। Logout/session clear-এ দুটোই পরিষ্কার হয়।
- Google Identity Services দিয়ে Google Sign-In; Google ID token backend-এর `POST /auth/google` endpoint-এ পাঠানো হয়।
- Request-এ Bearer token-এর পাশাপাশি `credentials: "include"` থাকে। Bearer token-সহ request 401 পেলে cookie authentication দিয়ে সর্বোচ্চ একবার retry হয়; অন্য error retry হয় না।
- App load-এ `/auth/me` দিয়ে session restore করা হয়। Admin ও passenger route role অনুযায়ী guard করা।
- API error-এর জন্য সাধারণ feedback দেখানো হয়; RTK Query cache tag-এর মাধ্যমে সংশ্লিষ্ট data refresh হয়।

## প্রযুক্তি

- React 19 ও Vite
- React Router
- Redux Toolkit এবং RTK Query
- Tailwind CSS
- Socket.IO Client
- `bkoi-gl` map rendering

## চালানোর নিয়ম

Node.js ও npm ইনস্টল থাকা প্রয়োজন।

```bash
npm install
```

Project root-এ `.env` ফাইল তৈরি করে `.env.example` অনুযায়ী মান দিন:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
VITE_BARIKOI_API_KEY=your_barikoi_api_key
```

তারপর development server চালান:

```bash
npm run dev
```

সাধারণত Vite terminal-এ local URL দেখায়। API base URL-এ চলমান backend প্রয়োজন; Google Sign-In-এর জন্য Google Cloud web OAuth Client ID এবং backend-এ configured একই `GOOGLE_CLIENT_ID` লাগবে; map দেখানোর জন্য বৈধ Barikoi API key-ও প্রয়োজন। `.env`-এর `VITE_` মান browser bundle-এ প্রকাশিত হয়, তাই এখানে Google Client Secret বা অন্য server secret রাখা যাবে না।

## Scripts

```bash
npm run dev      # Development server
npm run build    # Production build তৈরি
npm run preview  # Production build local-এ দেখা
npm run lint     # Oxlint চালানো
```

## মূল পেজ

- `/` — যাত্রীর trip search বা admin হলে admin dashboard-এ redirect
- `/login` — login
- `/register` — registration ও OTP verification
- `/tracking/:tripId/:busId` — যাত্রীর live trip tracking
- `/admin` — admin dashboard
- `/admin/bookings`, `/admin/users`, `/admin/companies`, `/admin/buses`, `/admin/drivers`, `/admin/trips`
- `/admin/routes`, `/admin/stop-gps`, `/admin/master-stops`, `/admin/route-master`, `/admin/tracking`

Admin page-গুলোতে প্রবেশের জন্য backend থেকে `admin` role-সহ authenticated account লাগবে। API route ও request contract-এর বিস্তারিত `FRONTEND_INTEGRATION_AUDIT.md` এবং `FRONTEND_INTEGRATION_GUIDE.md`-এ আছে।

## Project structure

```text
src/
  app/          Redux store এবং authentication state
  layouts/      Passenger ও admin layout
  pages/        যাত্রী এবং admin পেজ
  routes/       Route setup ও session restore
  services/     RTK Query API endpoints
```
