import { supabase, supabaseSetupMessage } from '../../lib/supabaseClient.js'

const capsuleSummaryFields = 'id,title,kind,theme,created_at,opens_at,opened_at,status'
const photoBucket = 'capsule-photos'

function requireSupabase() {
  if (!supabase) {
    throw new Error(supabaseSetupMessage)
  }

  return supabase
}

export async function fetchCapsules() {
  const client = requireSupabase()
  const { data, error } = await client
    .from('capsules')
    .select(capsuleSummaryFields)
    .order('created_at', { ascending: false })

  if (error) throw error
  if (!Array.isArray(data)) {
    throw new Error('타임캡슐 목록 응답이 올바르지 않습니다.')
  }

  return data
}

export async function fetchCapsuleSummary(capsuleId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('capsules')
    .select(capsuleSummaryFields)
    .eq('id', capsuleId)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('타임캡슐을 찾을 수 없거나 접근할 수 없습니다.')
  }

  return data
}

export async function openCapsule(capsuleId) {
  const client = requireSupabase()
  const { data, error } = await client.rpc('open_capsule', {
    p_capsule_id: capsuleId,
  })

  if (error) throw error

  if (
    !data
    || typeof data !== 'object'
    || !data.capsule
    || typeof data.letter_body !== 'string'
    || !Array.isArray(data.questions)
    || !Array.isArray(data.goals)
    || !Array.isArray(data.photos)
  ) {
    throw new Error('개봉한 타임캡슐의 내용 형식이 올바르지 않습니다.')
  }

  return data
}

export async function createOpenedPhotoUrls(photos) {
  const client = requireSupabase()

  return Promise.all(photos.map(async (photo) => {
    const { data, error } = await client.storage
      .from(photoBucket)
      .createSignedUrl(photo.object_path, 300)

    if (error) throw error
    if (!data?.signedUrl) {
      throw new Error('사진 열람 링크를 만들지 못했습니다.')
    }

    return { ...photo, signedUrl: data.signedUrl }
  }))
}

export async function updateGoalCompletion(capsuleId, goalId, isCompleted) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('capsule_goals')
    .update({ is_completed: isCompleted })
    .eq('capsule_id', capsuleId)
    .eq('id', goalId)
    .select('id,is_completed')
    .single()

  if (error) throw error
  if (!data || data.id !== goalId || data.is_completed !== isCompleted) {
    throw new Error('목표 달성 상태를 저장하지 못했습니다.')
  }

  return data
}
