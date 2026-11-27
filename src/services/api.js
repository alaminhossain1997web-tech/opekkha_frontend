import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

const baseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
const baseQueryWithBearer = fetchBaseQuery({
  baseUrl,
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    const token = localStorage.getItem("opekkha_access_token") || getState().auth?.accessToken;
    if (token) headers.set("authorization", `Bearer ${token}`);
    return headers;
  },
});
const cookieOnlyBaseQuery = fetchBaseQuery({ baseUrl, credentials: "include" });

async function baseQuery(args, api, extraOptions) {
  const token = localStorage.getItem("opekkha_access_token") || api.getState().auth?.accessToken;
  const result = await baseQueryWithBearer(args, api, extraOptions);
  if (token && result.error?.status === 401) {
    return cookieOnlyBaseQuery(args, api, extraOptions);
  }
  return result;
}

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["User", "AdminData", "MasterStops", "Bookings"],
  endpoints: (build) => ({
    register: build.mutation({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
    }),
    sendOtp: build.mutation({
      query: (body) => ({ url: "/auth/otp/send", method: "POST", body }),
    }),
    verifyOtp: build.mutation({
      query: (body) => ({ url: "/auth/otp/verify", method: "POST", body }),
    }),
    login: build.mutation({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    googleLogin: build.mutation({
      query: (idToken) => ({ url: "/auth/google", method: "POST", body: { idToken } }),
    }),
    logout: build.mutation({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
    me: build.query({ query: () => "/auth/me", providesTags: ["User"] }),
    autocomplete: build.query({
      query: (params) => ({ url: "/locations/autocomplete", params }),
    }),
    locationSearch: build.query({
      query: (params) => ({ url: "/locations/search", params }),
    }),
    placeDetails: build.query({
      query: (params) => ({ url: "/locations/details", params }),
    }),
    activeTrips: build.query({
      query: ({
        latitude,
        longitude,
        destinationLatitude,
        destinationLongitude,
      }) => ({
        url: "/trips/search/active",
        params: {
          latitude,
          longitude,
          destinationLatitude,
          destinationLongitude,
        },
      }),
    }),
    bookings: build.query({
      query: ({ page = 1, limit = 20, status, ...rest } = {}) => ({
        url: "/bookings",
        params: { page, limit, ...(status ? { status } : {}), ...rest },
      }),
      providesTags: ["Bookings"],
    }),
    createBooking: build.mutation({
      query: (body) => ({ url: "/bookings", method: "POST", body }),
      invalidatesTags: ["Bookings"],
    }),
    cancelBooking: build.mutation({
      query: (bookingId) => ({
        url: `/bookings/${encodeURIComponent(bookingId)}/cancel`,
        method: "PATCH",
      }),
      invalidatesTags: ["Bookings"],
    }),
    busTracking: build.query({
      query: (busId) => `/tracking/bus/${encodeURIComponent(busId)}`,
    }),
    routeTracking: build.query({
      query: (routeId) => `/tracking/route/${encodeURIComponent(routeId)}`,
    }),
    adminUsers: build.query({
      query: (params = {}) => ({ url: "/admin/users", params }),
      providesTags: ["AdminData"],
    }),
    adminUser: build.query({
      query: (id) => `/admin/users/${encodeURIComponent(id)}`,
    }),
    updateAdminUserRole: build.mutation({
      query: ({ id, role }) => ({
        url: `/admin/users/${encodeURIComponent(id)}/role`,
        method: "PATCH",
        body: { role },
      }),
      invalidatesTags: ["AdminData"],
    }),
    companies: build.query({
      query: (params = {}) => ({ url: "/companies", params }),
      providesTags: ["AdminData"],
    }),
    adminCompanies: build.query({
      query: (params = {}) => ({ url: "/companies/admin", params }),
      providesTags: ["AdminData"],
    }),
    adminCompany: build.query({
      query: (id) => `/companies/admin/${encodeURIComponent(id)}`,
    }),
    createCompany: build.mutation({
      query: (body) => ({ url: "/companies", method: "POST", body }),
      invalidatesTags: ["AdminData"],
    }),
    updateCompany: build.mutation({
      query: ({ id, body }) => ({
        url: `/companies/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminData"],
    }),
    assignCompanyOwner: build.mutation({
      query: ({ id, userId }) => ({
        url: `/companies/${encodeURIComponent(id)}/owner`,
        method: "PATCH",
        body: { userId },
      }),
      invalidatesTags: ["AdminData"],
    }),
    deactivateCompany: build.mutation({
      query: (id) => ({
        url: `/companies/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: ["AdminData"],
    }),
    buses: build.query({
      query: (params = {}) => ({ url: "/buses", params }),
      providesTags: ["AdminData"],
    }),
    createBus: build.mutation({
      query: (body) => ({ url: "/buses", method: "POST", body }),
      invalidatesTags: ["AdminData"],
    }),
    updateBus: build.mutation({
      query: ({ id, body }) => ({
        url: `/buses/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminData"],
    }),
    deactivateBus: build.mutation({
      query: (id) => ({
        url: `/buses/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: ["AdminData"],
    }),
    drivers: build.query({
      query: (params = {}) => ({ url: "/drivers", params }),
      providesTags: ["AdminData"],
    }),
    driver: build.query({
      query: (id) => `/drivers/${encodeURIComponent(id)}`,
    }),
    createDriver: build.mutation({
      query: (body) => ({ url: "/drivers", method: "POST", body }),
      invalidatesTags: ["AdminData"],
    }),
    updateDriver: build.mutation({
      query: ({ id, body }) => ({
        url: `/drivers/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminData"],
    }),
    deactivateDriver: build.mutation({
      query: (id) => ({
        url: `/drivers/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: ["AdminData"],
    }),
    assignDriverBus: build.mutation({
      query: ({ id, busId }) => ({
        url: `/drivers/${encodeURIComponent(id)}/assignment`,
        method: "PATCH",
        body: { busId },
      }),
      invalidatesTags: ["AdminData"],
    }),
    unassignDriverBus: build.mutation({
      query: (id) => ({
        url: `/drivers/${encodeURIComponent(id)}/assignment`,
        method: "DELETE",
      }),
      invalidatesTags: ["AdminData"],
    }),
    driverEligibility: build.query({
      query: (params) => ({ url: "/drivers/eligibility", params }),
    }),
    migrateDriverCompanies: build.mutation({
      query: (body) => ({
        url: "/drivers/migrate-missing-companies",
        method: "POST",
        body,
      }),
    }),
    routes: build.query({
      query: (params = {}) => ({ url: "/routes", params }),
      providesTags: ["AdminData"],
    }),
    masterStops: build.query({
      query: (params = {}) => ({ url: "/routes/stops", params }),
      providesTags: ["MasterStops"],
    }),
    calculateFare: build.query({
      query: (params) => ({ url: "/routes/calculate-fare", params }),
    }),
    route: build.query({ query: (id) => `/routes/${encodeURIComponent(id)}` }),
    routeStops: build.query({
      query: (id) => `/routes/${encodeURIComponent(id)}/stops`,
    }),
    routePath: build.query({
      query: (id) => `/routes/${encodeURIComponent(id)}/path`,
      providesTags: ["AdminData"],
    }),
    previewRoadRoute: build.mutation({
      query: (body) => ({ url: "/road-routes/preview", method: "POST", body }),
    }),
    adminLegacyRouteReferences: build.query({
      query: () => "/admin/route-master/legacy-references",
      providesTags: ["AdminData"],
    }),
    mapLegacyBusRoute: build.mutation({
      query: ({ busId, body }) => ({
        url: `/admin/route-master/buses/${encodeURIComponent(busId)}/route-mapping`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["AdminData"],
    }),
    generateRouteGeometry: build.mutation({
      query: ({ routeId, body }) => ({
        url: `/admin/route-master/routes/${encodeURIComponent(routeId)}/geometry/generate`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["AdminData", "MasterStops"],
    }),
    trips: build.query({
      query: (params = {}) => ({ url: "/trips", params }),
      providesTags: ["AdminData"],
    }),
    scheduledTripSearch: build.query({
      query: (params) => ({ url: "/trips/search", params }),
    }),
    passengerTripDetails: build.query({
      query: ({ tripId, ...params }) => ({
        url: `/trips/${encodeURIComponent(tripId)}/passenger-details`,
        params,
      }),
    }),
    trip: build.query({ query: (id) => `/trips/${encodeURIComponent(id)}` }),
    createTrip: build.mutation({
      query: (body) => ({ url: "/trips", method: "POST", body }),
      invalidatesTags: ["AdminData"],
    }),
    completeTrip: build.mutation({
      query: (id) => ({
        url: `/trips/${encodeURIComponent(id)}/complete`,
        method: "PATCH",
      }),
      invalidatesTags: ["AdminData"],
    }),
    cancelTrip: build.mutation({
      query: (id) => ({
        url: `/trips/${encodeURIComponent(id)}/cancel`,
        method: "PATCH",
      }),
      invalidatesTags: ["AdminData"],
    }),
    stopGpsReview: build.query({
      query: (routeId) =>
        `/admin/stop-gps/routes/${encodeURIComponent(routeId)}/stop-gps-review`,
      providesTags: ["AdminData"],
    }),
    verifyStopGps: build.mutation({
      query: ({ routeId, order, body }) => ({
        url: `/admin/stop-gps/routes/${encodeURIComponent(routeId)}/stops/${encodeURIComponent(order)}/location`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["AdminData"],
    }),
    verifyMasterStop: build.mutation({
      query: ({ stopCode, body }) => ({
        url: `/admin/stop-gps/master-stops/${encodeURIComponent(stopCode)}/location`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["MasterStops", "AdminData"],
    }),
    booking: build.query({
      query: (id) => `/bookings/${encodeURIComponent(id)}`,
      providesTags: ["Bookings"],
    }),
  }),
});

export const {
  useRegisterMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
  useLoginMutation,
  useGoogleLoginMutation,
  useLogoutMutation,
  useMeQuery,
  useLazyAutocompleteQuery,
  useLazyLocationSearchQuery,
  useLazyPlaceDetailsQuery,
  useLazyActiveTripsQuery,
  useBookingsQuery,
  useCreateBookingMutation,
  useCancelBookingMutation,
  useLazyBusTrackingQuery,
  useLazyRouteTrackingQuery,
  useAdminUsersQuery,
  useAdminUserQuery,
  useUpdateAdminUserRoleMutation,
  useCompaniesQuery,
  useAdminCompaniesQuery,
  useAdminCompanyQuery,
  useCreateCompanyMutation,
  useUpdateCompanyMutation,
  useAssignCompanyOwnerMutation,
  useDeactivateCompanyMutation,
  useBusesQuery,
  useCreateBusMutation,
  useUpdateBusMutation,
  useDeactivateBusMutation,
  useDriversQuery,
  useDriverQuery,
  useCreateDriverMutation,
  useUpdateDriverMutation,
  useDeactivateDriverMutation,
  useAssignDriverBusMutation,
  useUnassignDriverBusMutation,
  useDriverEligibilityQuery,
  useMigrateDriverCompaniesMutation,
  useRoutesQuery,
  useLazyRoutesQuery,
  useMasterStopsQuery,
  useLazyMasterStopsQuery,
  useCalculateFareQuery,
  useLazyCalculateFareQuery,
  useRouteQuery,
  useRouteStopsQuery,
  useLazyRouteStopsQuery,
  useRoutePathQuery,
  useLazyRoutePathQuery,
  usePreviewRoadRouteMutation,
  useAdminLegacyRouteReferencesQuery,
  useMapLegacyBusRouteMutation,
  useGenerateRouteGeometryMutation,
  useTripsQuery,
  useLazyTripsQuery,
  useScheduledTripSearchQuery,
  useLazyScheduledTripSearchQuery,
  usePassengerTripDetailsQuery,
  useLazyPassengerTripDetailsQuery,
  useTripQuery,
  useCreateTripMutation,
  useCompleteTripMutation,
  useCancelTripMutation,
  useStopGpsReviewQuery,
  useVerifyStopGpsMutation,
  useVerifyMasterStopMutation,
  useBookingQuery,
} = api;

export function getApiError(error) {
  if (error?.status === "FETCH_ERROR")
    return "Could not reach the Opekkha server. Check the backend address and your connection.";
  if (error?.status === "PARSING_ERROR")
    return "The server returned an unreadable response.";
  return error?.data?.message || "Something went wrong. Please try again.";
}
