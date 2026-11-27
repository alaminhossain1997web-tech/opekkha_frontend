import { createSlice } from '@reduxjs/toolkit'

const authSlice = createSlice({
  name: 'auth',
  initialState: { user: null, accessToken: localStorage.getItem('opekkha_access_token'), initialized: false },
  reducers: {
    setSession(state, action) {
      state.user = action.payload.user
      if (action.payload.accessToken) {
        state.accessToken = action.payload.accessToken
        localStorage.setItem('opekkha_access_token', action.payload.accessToken)
      }
    },
    clearSession(state) {
      state.user = null
      state.accessToken = null
      localStorage.removeItem('opekkha_access_token')
    },
    finishRestore(state) { state.initialized = true },
  },
})

export const { setSession, clearSession, finishRestore } = authSlice.actions
export default authSlice.reducer
