import { configureStore } from '@reduxjs/toolkit'
import auth from './authSlice'
import { api } from '../services/api'

export const store = configureStore({
  reducer: { auth, [api.reducerPath]: api.reducer },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
})
