import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { createAndSealCapsule } from './capsuleService.js'

const DRAFT_KEY_PREFIX = 'dear-future-me:capsule-draft:'
const GUEST_DRAFT_KEY = `${DRAFT_KEY_PREFIX}guest`
const GUEST_RESUME_KEY = 'dear-future-me:resume-guest-draft'

const moods = ['기쁨', '평온', '설렘', '걱정', '그리움', '다짐']

const kinds = [
  { value: 'letter', label: '나에게 보내는 편지' },
  { value: 'goal', label: '목표 타임캡슐' },
  { value: 'memory', label: '추억 타임캡슐' },
  { value: 'birthday', label: '생일 타임캡슐' },
]

const themes = [
  { value: 'linen', label: '린넨 편지', color: '#e8d9c8' },
  { value: 'blush', label: '따뜻한 장미', color: '#d9aaa0' },
  { value: 'lavender', label: '라벤더 밤', color: '#b8a9c5' },
  { value: 'dusk', label: '저녁 하늘', color: '#8797a8' },
]

const datePresets = [
  { label: '30일 뒤', days: 30 },
  { label: '100일 뒤', days: 100 },
  { label: '6개월 뒤', months: 6 },
  { label: '1년 뒤', months: 12 },
  { label: '3년 뒤', months: 36 },
  { label: '5년 뒤', months: 60 },
]

const allowedPhotoTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

const maxPhotoSize = 5 * 1024 * 1024

function toLocalDateTimeValue(date) {
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000,
  )

  return localDate.toISOString().slice(0, 16)
}

function getPresetDate(preset) {
  const date = new Date()

  if (preset.days) {
    date.setDate(date.getDate() + preset.days)
    return date
  }

  const originalDay = date.getDate()

  date.setDate(1)
  date.setMonth(date.getMonth() + preset.months)

  const lastDay = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
  ).getDate()

  date.setDate(Math.min(originalDay, lastDay))

  return date
}

function createEmptyDraft() {
  return {
    title: '',
    kind: 'letter',
    letterBody: '',
    mood: '',
    questions: [''],
    goals: [''],
    opensAt: '',
    theme: 'linen',
  }
}

function cleanStringList(value, fallback, maximum) {
  return Array.isArray(value)
    ? value
        .filter((item) => typeof item === 'string')
        .slice(0, maximum)
    : fallback
}

function readLocalDraft(key) {
  try {
    const stored = window.localStorage.getItem(key)

    if (!stored) {
      return {
        draft: createEmptyDraft(),
        error: '',
      }
    }

    const parsed = JSON.parse(stored)

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      throw new Error('임시저장한 내용의 형식이 올바르지 않습니다.')
    }

    const empty = createEmptyDraft()

    return {
      draft: {
        ...empty,
        title: typeof parsed.title === 'string'
          ? parsed.title.slice(0, 120)
          : '',
        kind: kinds.some((item) => item.value === parsed.kind)
          ? parsed.kind
          : empty.kind,
        letterBody: typeof parsed.letterBody === 'string'
          ? parsed.letterBody.slice(0, 20000)
          : '',
        mood: moods.includes(parsed.mood) ? parsed.mood : '',
        questions: cleanStringList(
          parsed.questions,
          empty.questions,
          5,
        ),
        goals: cleanStringList(
          parsed.goals,
          empty.goals,
          20,
        ),
        opensAt: typeof parsed.opensAt === 'string'
          ? parsed.opensAt
          : '',
        theme: themes.some((item) => item.value === parsed.theme)
          ? parsed.theme
          : empty.theme,
      },
      error: '',
    }
  } catch (error) {
    return {
      draft: createEmptyDraft(),
      error: error instanceof Error
        ? error.message
        : '임시저장 내용을 불러오지 못했습니다.',
    }
  }
}

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : '요청을 완료하지 못했습니다. 다시 시도해주세요.'
}

async function matchesImageSignature(file) {
  const bytes = new Uint8Array(
    await file.slice(0, 12).arrayBuffer(),
  )

  if (file.type === 'image/jpeg') {
    return bytes.length >= 3
      && bytes[0] === 0xff
      && bytes[1] === 0xd8
      && bytes[2] === 0xff
  }

  if (file.type === 'image/png') {
    const signature = [
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]

    return signature.every(
      (byte, index) => bytes[index] === byte,
    )
  }

  if (file.type === 'image/webp') {
    return bytes.length >= 12
      && bytes[0] === 0x52
      && bytes[1] === 0x49
      && bytes[2] === 0x46
      && bytes[3] === 0x46
      && bytes[8] === 0x57
      && bytes[9] === 0x45
      && bytes[10] === 0x42
      && bytes[11] === 0x50
  }

  return false
}

function formatFileSize(size) {
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

function CapsuleComposer() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const userId = user?.id ?? ''
  const userDraftKey = userId
    ? `${DRAFT_KEY_PREFIX}${userId}`
    : GUEST_DRAFT_KEY

  const saveTimerRef = useRef(null)
  const dialogRef = useRef(null)
  const photoPreviewUrlsRef = useRef(new Set())

  const initialQuestionRef = useRef(
    typeof location.state?.initialQuestion === 'string'
      ? location.state.initialQuestion.trim()
      : '',
  )

  const [form, setForm] = useState(createEmptyDraft)
  const [activeDraftKey, setActiveDraftKey] = useState('')
  const [pendingQuestion, setPendingQuestion] = useState('')
  const [draftError, setDraftError] = useState('')
  const [saveStatus, setSaveStatus] = useState('')
  const [minimumOpenAt, setMinimumOpenAt] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [photos, setPhotos] = useState([])
  const [sealedCapsuleId, setSealedCapsuleId] = useState('')
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isValidatingPhotos, setIsValidatingPhotos] = useState(false)
  const [showLoginNotice, setShowLoginNotice] = useState(false)

  useEffect(() => {
    if (isLoading) return undefined

    let cancelled = false

    const timer = window.setTimeout(() => {
      if (cancelled) return

      let key = userDraftKey

      try {
        const shouldResumeGuest =
          Boolean(userId)
          && window.sessionStorage.getItem(GUEST_RESUME_KEY) === '1'
          && Boolean(window.localStorage.getItem(GUEST_DRAFT_KEY))

        if (shouldResumeGuest) {
          key = GUEST_DRAFT_KEY
        }
      } catch {
        // 저장소 접근이 제한되면 사용자별 기본 키를 사용합니다.
      }

      const { draft, error } = readLocalDraft(key)

      const initialQuestion = initialQuestionRef.current
      const questions = [...draft.questions]

      let questionToAdd = initialQuestion

      if (initialQuestion && questions.includes(initialQuestion)) {
        questionToAdd = ''
      } else if (initialQuestion) {
        const emptyIndex = questions.findIndex(
          (question) => !question.trim(),
        )

        if (emptyIndex >= 0) {
          questions[emptyIndex] = initialQuestion
          questionToAdd = ''
        } else if (questions.length < 5) {
          questions.push(initialQuestion)
          questionToAdd = ''
        }
      }

      setForm({ ...draft, questions })
      setPendingQuestion(questionToAdd)
      setDraftError(error)
      setActiveDraftKey(key)
      setMinimumOpenAt(
        toLocalDateTimeValue(new Date(Date.now() + 60000)),
      )
      setSaveStatus('작성 중인 내용은 이 브라우저에 자동 임시저장됩니다.')

      if (initialQuestion) {
        initialQuestionRef.current = ''
        navigate(location.pathname, {
          replace: true,
          state: null,
        })
      }
    }, 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isLoading, userDraftKey, userId, location.pathname, navigate])

  useEffect(() => {
    if (!activeDraftKey || sealedCapsuleId) return undefined

    window.clearTimeout(saveTimerRef.current)

    saveTimerRef.current = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          activeDraftKey,
          JSON.stringify(form),
        )

        setDraftError('')
        setSaveStatus('이 브라우저에 임시저장했습니다.')
      } catch (error) {
        setDraftError(getErrorMessage(error))
        setSaveStatus('')
      }
    }, 500)

    return () => {
      window.clearTimeout(saveTimerRef.current)
    }
  }, [activeDraftKey, form, sealedCapsuleId])

  useEffect(() => {
    if (isConfirmOpen) {
      dialogRef.current?.showModal()
    } else if (dialogRef.current?.open) {
      dialogRef.current.close()
    }
  }, [isConfirmOpen])

  useEffect(() => () => {
    photoPreviewUrlsRef.current.forEach((url) => {
      URL.revokeObjectURL(url)
    })

    photoPreviewUrlsRef.current.clear()
  }, [])

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))

    setErrorMessage('')
  }

  function updateList(field, index, value) {
    setForm((current) => ({
      ...current,
      [field]: current[field].map(
        (item, itemIndex) =>
          itemIndex === index ? value : item,
      ),
    }))

    setErrorMessage('')
  }

  function addListItem(field, maximum) {
    setForm((current) => {
      if (current[field].length >= maximum) return current

      return {
        ...current,
        [field]: [...current[field], ''],
      }
    })
  }

  function removeListItem(field, index) {
    setForm((current) => ({
      ...current,
      [field]: current[field].filter(
        (_, itemIndex) => itemIndex !== index,
      ),
    }))
  }

  function addPendingQuestion() {
    if (!pendingQuestion) return

    const emptyIndex = form.questions.findIndex(
      (question) => !question.trim(),
    )

    if (emptyIndex >= 0) {
      updateList('questions', emptyIndex, pendingQuestion)
      setPendingQuestion('')
      return
    }

    if (form.questions.length < 5) {
      setForm((current) => ({
        ...current,
        questions: [...current.questions, pendingQuestion],
      }))

      setPendingQuestion('')
    }
  }

  async function handlePhotoSelection(event) {
    const selectedFiles = Array.from(
      event.currentTarget.files ?? [],
    )

    event.currentTarget.value = ''
    setPhotoError('')

    if (!userId) {
      setPhotoError('사진은 로그인 후 첨부할 수 있습니다.')
      return
    }

    if (photos.length + selectedFiles.length > 5) {
      setPhotoError('사진은 최대 5장까지 첨부할 수 있습니다.')
      return
    }

    setIsValidatingPhotos(true)

    try {
      for (const file of selectedFiles) {
        if (!allowedPhotoTypes.includes(file.type)) {
          throw new Error(
            'JPEG, PNG, WebP 형식의 사진만 첨부할 수 있습니다.',
          )
        }

        if (file.size === 0 || file.size > maxPhotoSize) {
          throw new Error(
            '사진은 파일당 5MB 이하만 첨부할 수 있습니다.',
          )
        }

        if (!(await matchesImageSignature(file))) {
          throw new Error(
            `${file.name}: 이미지 파일 형식이 올바르지 않습니다.`,
          )
        }
      }

      const newPhotos = []

      try {
        selectedFiles.forEach((file) => {
          const previewUrl = URL.createObjectURL(file)

          photoPreviewUrlsRef.current.add(previewUrl)

          newPhotos.push({
            id: crypto.randomUUID(),
            file,
            previewUrl,
          })
        })
      } catch (error) {
        newPhotos.forEach((photo) => {
          URL.revokeObjectURL(photo.previewUrl)
          photoPreviewUrlsRef.current.delete(photo.previewUrl)
        })

        throw error
      }

      setPhotos((current) => [...current, ...newPhotos])
    } catch (error) {
      setPhotoError(getErrorMessage(error))
    } finally {
      setIsValidatingPhotos(false)
    }
  }

  function removePhoto(photoId) {
    const photo = photos.find((item) => item.id === photoId)

    if (!photo) return

    URL.revokeObjectURL(photo.previewUrl)
    photoPreviewUrlsRef.current.delete(photo.previewUrl)

    setPhotos((current) =>
      current.filter((item) => item.id !== photoId),
    )

    setPhotoError('')
  }

  function clearPhotoPreviews() {
    photos.forEach((photo) => {
      URL.revokeObjectURL(photo.previewUrl)
      photoPreviewUrlsRef.current.delete(photo.previewUrl)
    })

    setPhotos([])
  }

  function saveDraftImmediately() {
    window.clearTimeout(saveTimerRef.current)

    window.localStorage.setItem(
      activeDraftKey,
      JSON.stringify(form),
    )
  }

  function goToLogin(path) {
    try {
      window.localStorage.setItem(
        GUEST_DRAFT_KEY,
        JSON.stringify(form),
      )

      window.sessionStorage.setItem(
        GUEST_RESUME_KEY,
        '1',
      )

      setDraftError('')
      setShowLoginNotice(false)

      navigate(path, {
        state: {
          from: {
            pathname: '/capsules/new',
          },
        },
      })
    } catch (error) {
      setDraftError(
        `작성 내용을 저장하지 못해 이동을 중단했습니다. ${getErrorMessage(error)}`,
      )
    }
  }

  function openSealConfirmation(event) {
    event.preventDefault()
    setErrorMessage('')

    const openTime = new Date(form.opensAt).getTime()

    if (!Number.isFinite(openTime) || openTime <= Date.now()) {
      setErrorMessage(
        '개봉 날짜와 시간은 현재보다 미래로 선택해주세요.',
      )
      return
    }

    if (!form.title.trim() || !form.letterBody.trim()) {
      setErrorMessage('제목과 편지 내용을 입력해주세요.')
      return
    }

    if (!userId) {
      try {
        saveDraftImmediately()
        setShowLoginNotice(true)
      } catch (error) {
        setDraftError(
          `임시저장에 실패했습니다. ${getErrorMessage(error)}`,
        )
      }

      return
    }

    setIsConfirmOpen(true)
  }

  async function sealCapsule() {
    if (!userId) {
      setIsConfirmOpen(false)
      setShowLoginNotice(true)
      return
    }

    setIsConfirmOpen(false)
    setIsSubmitting(true)
    setErrorMessage('')

    try {
      const capsuleId = await createAndSealCapsule(
        {
          ...form,
          title: form.title.trim(),
          letterBody: form.letterBody.trim(),
          opensAt: new Date(form.opensAt).toISOString(),
          questions: form.questions
            .map((question) => question.trim())
            .filter(Boolean),
          goals: form.goals
            .map((goal) => goal.trim())
            .filter(Boolean),
        },
        photos.map((photo) => photo.file),
        userId,
      )

      window.clearTimeout(saveTimerRef.current)

      let cleanupError = ''

      try {
        window.localStorage.removeItem(activeDraftKey)

        if (activeDraftKey === GUEST_DRAFT_KEY) {
          window.sessionStorage.removeItem(GUEST_RESUME_KEY)
        }
      } catch (error) {
        cleanupError = getErrorMessage(error)
      }

      setSealedCapsuleId(capsuleId)
      setDraftError(cleanupError)
      clearPhotoPreviews()
      setForm(createEmptyDraft())
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading || !activeDraftKey) {
    return (
      <div
        className="auth-loading"
        role="status"
        aria-live="polite"
      >
        이 브라우저의 임시저장 내용을 불러오고 있어요.
      </div>
    )
  }

  if (sealedCapsuleId) {
    return (
      <section
        className="capsule-success"
        aria-labelledby="sealed-title"
      >
        <div className="success-seal" aria-hidden="true">
          d
        </div>

        <p className="eyebrow">
          SEALED WITH CARE
        </p>

        <h1 id="sealed-title">
          타임캡슐을 봉인했어요.
        </h1>

        <p>
          정해둔 날이 오기 전까지 편지 내용은 열람할 수 없습니다.
        </p>

        <p className="success-id">
          캡슐 번호 <code>{sealedCapsuleId}</code>
        </p>

        {draftError && (
          <div className="auth-message error" role="alert">
            {draftError}
          </div>
        )}

        <Link className="primary-link" to="/capsules">
          나의 타임캡슐 보기
        </Link>
      </section>
    )
  }

  return (
    <section
      className="capsule-editor"
      aria-labelledby="composer-title"
    >
      <div className="composer-heading">
        <p className="eyebrow">
          <span aria-hidden="true">✦</span>
          A LETTER THROUGH TIME
        </p>

        <h1 id="composer-title">
          미래의 나에게 편지 쓰기
        </h1>

        <p>
          지금의 마음을 천천히 담아보세요.
          작성 중인 내용은 이 브라우저에 임시저장됩니다.
        </p>

        <div
          className="draft-status"
          role="status"
          aria-live="polite"
        >
          <span className="status-dot" aria-hidden="true" />
          {saveStatus}
        </div>
      </div>

      {pendingQuestion && (
        <div className="question-prefill-note" role="status">
          <p>
            전달받은 질문을 아직 넣지 못했어요.
            질문은 최대 5개까지 담을 수 있습니다.
          </p>

          <blockquote>{pendingQuestion}</blockquote>

          <button
            type="button"
            onClick={addPendingQuestion}
            disabled={
              form.questions.length >= 5
              && form.questions.every((question) => question.trim())
            }
          >
            빈 질문 칸에 추가
          </button>
        </div>
      )}

      <form
        className="capsule-form"
        onSubmit={openSealConfirmation}
      >
        <section
          className="form-section"
          aria-labelledby="basics-title"
        >
          <div className="form-section-heading">
            <span className="form-step">01</span>

            <div>
              <h2 id="basics-title">편지의 첫 장</h2>
              <p>이 순간을 떠올릴 수 있는 제목과 종류를 정해주세요.</p>
            </div>
          </div>

          <div className="form-grid two-columns">
            <label className="form-field">
              <span>
                타임캡슐 제목 <b aria-hidden="true">*</b>
              </span>

              <input
                type="text"
                maxLength={120}
                placeholder="예: 스물다섯의 봄에게"
                value={form.title}
                onChange={(event) =>
                  updateField('title', event.target.value)
                }
                required
              />
            </label>

            <label className="form-field">
              <span>
                타임캡슐 종류 <b aria-hidden="true">*</b>
              </span>

              <select
                value={form.kind}
                onChange={(event) =>
                  updateField('kind', event.target.value)
                }
              >
                {kinds.map((kind) => (
                  <option key={kind.value} value={kind.value}>
                    {kind.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section
          className="form-section"
          aria-labelledby="letter-title"
        >
          <div className="form-section-heading">
            <span className="form-step">02</span>

            <div>
              <h2 id="letter-title">오늘의 마음</h2>
              <p>
                미래의 나에게만 들려주고 싶은 이야기를 적어보세요.
              </p>
            </div>
          </div>

          <label className="form-field">
            <span>
              미래의 나에게 보내는 편지
              <b aria-hidden="true"> *</b>
            </span>

            <textarea
              rows={8}
              maxLength={20000}
              placeholder="요즘 나는 어떤 하루를 보내고 있나요?"
              value={form.letterBody}
              onChange={(event) =>
                updateField('letterBody', event.target.value)
              }
              required
            />

            <span className="field-hint">
              {form.letterBody.length.toLocaleString()} / 20,000자
            </span>
          </label>

          <fieldset className="mood-fieldset">
            <legend>
              현재의 기분
              <span className="optional-label"> 선택</span>
            </legend>

            <div className="mood-options">
              {moods.map((mood) => (
                <label
                  key={mood}
                  className={
                    `mood-option${form.mood === mood ? ' selected' : ''}`
                  }
                >
                  <input
                    type="radio"
                    name="mood"
                    value={mood}
                    checked={form.mood === mood}
                    onChange={() => updateField('mood', mood)}
                  />

                  <span>{mood}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section
          className="form-section"
          aria-labelledby="future-title"
        >
          <div className="form-section-heading">
            <span className="form-step">03</span>

            <div>
              <h2 id="future-title">
                미래에 남길 질문과 목표
              </h2>

              <p>
                시간이 지난 뒤 확인하고 싶은 질문과 다짐을 적어주세요.
              </p>
            </div>
          </div>

          <div className="list-editor">
            <div className="list-editor-heading">
              <h3>미래의 나에게 질문</h3>
              <span className="optional-label">
                선택 · 최대 5개
              </span>
            </div>

            {form.questions.map((question, index) => (
              <div
                className="list-input-row"
                key={`question-${index}`}
              >
                <label
                  className="sr-only"
                  htmlFor={`question-${index}`}
                >
                  질문 {index + 1}
                </label>

                <input
                  id={`question-${index}`}
                  type="text"
                  maxLength={500}
                  placeholder="예: 그때도 이 일을 좋아하고 있니?"
                  value={question}
                  onChange={(event) =>
                    updateList(
                      'questions',
                      index,
                      event.target.value,
                    )
                  }
                />

                <button
                  className="remove-item"
                  type="button"
                  onClick={() =>
                    removeListItem('questions', index)
                  }
                  aria-label={`질문 ${index + 1} 삭제`}
                >
                  −
                </button>
              </div>
            ))}

            {form.questions.length < 5 && (
              <button
                className="add-item"
                type="button"
                onClick={() => addListItem('questions', 5)}
              >
                + 질문 추가
              </button>
            )}
          </div>

          <div className="list-editor">
            <div className="list-editor-heading">
              <h3>이루고 싶은 목표</h3>
              <span className="optional-label">
                선택 · 최대 20개
              </span>
            </div>

            {form.goals.map((goal, index) => (
              <div
                className="list-input-row"
                key={`goal-${index}`}
              >
                <label
                  className="sr-only"
                  htmlFor={`goal-${index}`}
                >
                  목표 {index + 1}
                </label>

                <input
                  id={`goal-${index}`}
                  type="text"
                  maxLength={500}
                  placeholder="예: 매주 나를 위한 산책하기"
                  value={goal}
                  onChange={(event) =>
                    updateList(
                      'goals',
                      index,
                      event.target.value,
                    )
                  }
                />

                <button
                  className="remove-item"
                  type="button"
                  onClick={() =>
                    removeListItem('goals', index)
                  }
                  aria-label={`목표 ${index + 1} 삭제`}
                >
                  −
                </button>
              </div>
            ))}

            {form.goals.length < 20 && (
              <button
                className="add-item"
                type="button"
                onClick={() => addListItem('goals', 20)}
              >
                + 목표 추가
              </button>
            )}
          </div>
        </section>

        <section
          className="form-section"
          aria-labelledby="open-date-title"
        >
          <div className="form-section-heading">
            <span className="form-step">04</span>

            <div>
              <h2 id="open-date-title">다시 만날 날짜</h2>
              <p>개봉 날짜와 시간은 현재보다 미래여야 합니다.</p>
            </div>
          </div>

          <div
            className="date-presets"
            aria-label="개봉 날짜 빠른 선택"
          >
            {datePresets.map((preset) => (
              <button
                className="date-preset"
                key={preset.label}
                type="button"
                onClick={() =>
                  updateField(
                    'opensAt',
                    toLocalDateTimeValue(getPresetDate(preset)),
                  )
                }
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="form-field date-field">
            <span>
              직접 날짜와 시간 선택
              <b aria-hidden="true"> *</b>
            </span>

            <input
              type="datetime-local"
              min={minimumOpenAt}
              value={form.opensAt}
              onFocus={() =>
                setMinimumOpenAt(
                  toLocalDateTimeValue(
                    new Date(Date.now() + 60000),
                  ),
                )
              }
              onChange={(event) =>
                updateField('opensAt', event.target.value)
              }
              required
            />
          </label>

          <p className="field-hint">
            선택한 시간대 기준으로 저장하며,
            서버에서도 개봉 시각을 검증합니다.
          </p>
        </section>

        <section
          className="form-section"
          aria-labelledby="theme-title"
        >
          <div className="form-section-heading">
            <span className="form-step">05</span>

            <div>
              <h2 id="theme-title">편지의 분위기</h2>
              <p>
                타임캡슐을 열었을 때 만날 디자인을 골라주세요.
              </p>
            </div>
          </div>

          <fieldset className="theme-options">
            <legend className="sr-only">
              타임캡슐 디자인 테마
            </legend>

            {themes.map((theme) => (
              <label
                key={theme.value}
                className={
                  `theme-option${form.theme === theme.value ? ' selected' : ''}`
                }
              >
                <input
                  type="radio"
                  name="theme"
                  value={theme.value}
                  checked={form.theme === theme.value}
                  onChange={() =>
                    updateField('theme', theme.value)
                  }
                />

                <span
                  className="theme-swatch"
                  style={{ '--theme-color': theme.color }}
                  aria-hidden="true"
                />

                <span>{theme.label}</span>
              </label>
            ))}
          </fieldset>
        </section>

        <section
          className="photo-next-step"
          aria-label="사진 첨부 안내"
        >
          <span
            className="photo-next-icon"
            aria-hidden="true"
          >
            ▧
          </span>

          <div>
            <strong>
              지금의 순간을 사진으로 남겨보세요.
            </strong>

            <p>
              JPEG, PNG, WebP · 장당 5MB 이하 · 최대 5장.
              새로고침 후에는 다시 첨부해야 합니다.
            </p>

            {!userId && (
              <p>
                사진 첨부는 로그인 후 이용할 수 있습니다.
              </p>
            )}
          </div>

          <label className="photo-select-button">
            {isValidatingPhotos
              ? '사진 확인 중...'
              : userId
                ? '사진 선택'
                : '로그인 후 첨부'}

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handlePhotoSelection}
              disabled={
                !userId
                || isValidatingPhotos
                || isSubmitting
                || photos.length >= 5
              }
            />
          </label>
        </section>

        {photos.length > 0 && (
          <div
            className="photo-preview-grid"
            aria-label="첨부 사진 미리보기"
          >
            {photos.map((photo) => (
              <article
                className="photo-preview-card"
                key={photo.id}
              >
                <img
                  src={photo.previewUrl}
                  alt={photo.file.name}
                />

                <div className="photo-preview-meta">
                  <span title={photo.file.name}>
                    {photo.file.name}
                  </span>

                  <small>
                    {formatFileSize(photo.file.size)}
                  </small>
                </div>

                <button
                  type="button"
                  className="photo-remove-button"
                  onClick={() => removePhoto(photo.id)}
                  disabled={isSubmitting}
                  aria-label={`${photo.file.name} 삭제`}
                >
                  ×
                </button>
              </article>
            ))}
          </div>
        )}

        {photoError && (
          <p className="form-error" role="alert">
            {photoError}
          </p>
        )}

        {draftError && (
          <p className="form-error" role="alert">
            {draftError}
          </p>
        )}

        {errorMessage && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}

        <div className="composer-actions">
          <span className="composer-note">
            봉인 후에는 개봉일까지 내용을 수정하거나 확인할 수 없습니다.
          </span>

          <button
            className="seal-submit"
            type="submit"
            disabled={isSubmitting || isValidatingPhotos}
          >
            {isValidatingPhotos
              ? '사진 확인 중...'
              : userId
                ? '봉인 전 내용 확인하기'
                : '편지 저장하고 봉인 준비하기'}
          </button>
        </div>
      </form>

      {/* 로그인 안내 */}
      {showLoginNotice && (
        <div
          className="auth-notice"
          role="region"
          aria-label="로그인 안내"
        >
          <strong>
            소중한 편지를 안전하게 보관할까요?
          </strong>

          <p>
            작성한 편지를 미래의 나에게 보내려면
            로그인 또는 회원가입이 필요해요.
          </p>

          <p>
            지금까지 작성한 내용은 이 브라우저에 보관됩니다.
          </p>

          <div className="dialog-actions">
            <button
              className="primary-link"
              type="button"
              onClick={() => goToLogin('/login')}
            >
              로그인하고 계속하기
            </button>

            <button
              className="secondary-link"
              type="button"
              onClick={() => goToLogin('/signup')}
            >
              회원가입하기
            </button>

            <button
              className="secondary-link"
              type="button"
              onClick={() => setShowLoginNotice(false)}
            >
              편지 계속 작성하기
            </button>
          </div>
        </div>
      )}

      {/* 최종 봉인 확인 */}
      <dialog
        className="seal-dialog"
        ref={dialogRef}
        onCancel={() => setIsConfirmOpen(false)}
        onClose={() => setIsConfirmOpen(false)}
        aria-labelledby="seal-dialog-title"
      >
        <div
          className="dialog-seal"
          aria-hidden="true"
        >
          d
        </div>

        <p className="eyebrow">
          ONE LAST MOMENT
        </p>

        <h2 id="seal-dialog-title">
          이 편지를 봉인할까요?
        </h2>

        <p>
          한 번 봉인하면 개봉일까지 편지 내용을 확인할 수 없습니다.
        </p>

        <div className="dialog-actions">
          <button
            className="secondary-link"
            type="button"
            onClick={() => setIsConfirmOpen(false)}
          >
            조금 더 쓸게요
          </button>

          <button
            className="primary-link"
            type="button"
            onClick={sealCapsule}
            disabled={isSubmitting || isValidatingPhotos}
          >
            {isSubmitting
              ? '봉인하는 중...'
              : '타임캡슐 봉인하기'}
          </button>
        </div>
      </dialog>
    </section>
  )
}

export default CapsuleComposer
