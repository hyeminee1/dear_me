import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
const hasCredentials = Boolean(supabaseUrl && supabaseAnonKey)

let hasValidUrl = false

if (hasCredentials) {
  try {
    const parsedUrl = new URL(supabaseUrl)
    hasValidUrl = parsedUrl.protocol === 'https:' || parsedUrl.hostname === 'localhost'
  } catch {
    hasValidUrl = false
  }
}

export const supabaseSetupMessage = !hasCredentials
  ? 'Supabase 연결 설정이 필요합니다. 프로젝트의 .env 파일에 URL과 anon 키를 입력하세요.'
  : !hasValidUrl
    ? 'VITE_SUPABASE_URL은 올바른 HTTPS Supabase 주소여야 합니다.'
    : ''

export const isSupabaseConfigured = hasCredentials && hasValidUrl

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        persistSession: true,
      },
    })
  : null
