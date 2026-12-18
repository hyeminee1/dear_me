import { supabase, supabaseSetupMessage } from '../../lib/supabaseClient.js'

const PHOTO_BUCKET = 'capsule-photos'
const MAX_PHOTOS = 5
const MAX_PHOTO_SIZE = 5 * 1024 * 1024

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : typeof error?.message === 'string'
      ? error.message
      : '알 수 없는 저장 오류가 발생했습니다.'
}

function getFileExtension(contentType) {
  const extensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }

  return extensions[contentType]
}

function getSealParameters(capsuleId, capsule) {
  return {
    p_capsule_id: capsuleId,
    p_letter_body: capsule.letterBody,
    p_mood: capsule.mood || null,
    p_questions: capsule.questions,
    p_goals: capsule.goals,
  }
}

export async function createAndSealCapsule(capsule, photoFiles = [], userId) {
  if (!supabase) {
    throw new Error(supabaseSetupMessage)
  }

  if (photoFiles.length > MAX_PHOTOS) {
    throw new Error('사진은 최대 5장까지 첨부할 수 있습니다.')
  }

  if (photoFiles.some((file) => !getFileExtension(file.type) || file.size < 1 || file.size > MAX_PHOTO_SIZE)) {
    throw new Error('JPEG, PNG, WebP 형식의 5MB 이하 사진만 업로드할 수 있습니다.')
  }

  if (photoFiles.length === 0) {
    const { data, error } = await supabase.rpc('create_and_seal_capsule', {
      p_title: capsule.title,
      p_kind: capsule.kind,
      p_opens_at: capsule.opensAt,
      p_theme: capsule.theme,
      p_letter_body: capsule.letterBody,
      p_mood: capsule.mood || null,
      p_questions: capsule.questions,
      p_goals: capsule.goals,
    })

    if (error) throw error
    if (typeof data !== 'string' || !data) {
      throw new Error('타임캡슐 저장 응답이 올바르지 않습니다.')
    }

    return data
  }

  if (!userId) {
    throw new Error('로그인한 사용자 정보를 확인할 수 없습니다.')
  }

  const { data: capsuleId, error: createError } = await supabase.rpc('create_capsule_draft', {
    p_title: capsule.title,
    p_kind: capsule.kind,
    p_opens_at: capsule.opensAt,
    p_theme: capsule.theme,
  })

  if (createError) throw createError
  if (typeof capsuleId !== 'string' || !capsuleId) {
    throw new Error('임시 타임캡슐 생성 응답이 올바르지 않습니다.')
  }

  const attemptedPaths = []

  try {
    for (const file of photoFiles) {
      const extension = getFileExtension(file.type)
      if (!extension) {
        throw new Error('JPEG, PNG, WebP 형식의 사진만 업로드할 수 있습니다.')
      }

      const objectPath = `${userId}/${capsuleId}/${crypto.randomUUID()}.${extension}`
      const { error: reservationError } = await supabase.rpc('reserve_capsule_photo', {
        p_capsule_id: capsuleId,
        p_object_path: objectPath,
        p_content_type: file.type,
        p_byte_size: file.size,
      })

      if (reservationError) throw reservationError

      attemptedPaths.push(objectPath)
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(objectPath, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: false,
        })

      if (uploadError) throw uploadError
    }

    const { error: sealError } = await supabase.rpc(
      'seal_capsule',
      getSealParameters(capsuleId, capsule),
    )

    if (sealError) throw sealError
    return capsuleId
  } catch (error) {
    const cleanupErrors = []

    for (const objectPath of attemptedPaths.reverse()) {
      try {
        const { error: removeError } = await supabase.storage
          .from(PHOTO_BUCKET)
          .remove([objectPath])

        if (removeError) cleanupErrors.push(getErrorMessage(removeError))
      } catch (removeError) {
        cleanupErrors.push(getErrorMessage(removeError))
      }
    }

    let discardError
    try {
      const { error } = await supabase.rpc('discard_capsule_draft', {
        p_capsule_id: capsuleId,
      })
      discardError = error
    } catch (error) {
      discardError = error
    }

    if (discardError) {
      const details = [getErrorMessage(discardError), ...cleanupErrors].join(' ')
      throw new Error(
        `${getErrorMessage(error)} 임시 캡슐 자동 정리에 실패했습니다. 캡슐 번호 ${capsuleId}. ${details}`,
      )
    }

    throw error
  }
}
