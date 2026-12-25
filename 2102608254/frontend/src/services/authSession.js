import { supabase } from './supabase.js'
import { createAccessTokenProvider } from './sessionToken.js'

export const getCurrentAccessToken = supabase
  ? createAccessTokenProvider(supabase.auth, () => Date.now(), (diagnostic) => {
      console.info('[policy-atlas] auth_token_selected', diagnostic)
    })
  : async () => { throw new Error('Your session has expired. Sign in again to continue.') }
