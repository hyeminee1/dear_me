import { supabase, supabaseSetupMessage } from '../../lib/supabaseClient.js'

function requireSupabase() {
  if (!supabase) {
    throw new Error(supabaseSetupMessage)
  }

  return supabase
}

function getRedirectUrl(route) {
  const redirectUrl = new URL(window.location.pathname, window.location.origin)
  redirectUrl.hash = `/${route}`
  return redirectUrl.toString()
}

export async function signUpWithEmail(email, password) {
  const client = requireSupabase()
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: getRedirectUrl('login'),
    },
  })

  if (error) throw error
  return data
}

export async function signInWithEmail(email, password) {
  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({ email, password })

  if (error) throw error
  return data
}

export async function signOut() {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()

  if (error) throw error
}

export async function sendPasswordReset(email) {
  const client = requireSupabase()
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: getRedirectUrl('reset-password'),
  })

  if (error) throw error
}

export async function updatePassword(password) {
  const client = requireSupabase()
  const { data, error } = await client.auth.updateUser({ password })

  if (error) throw error
  return data
}
