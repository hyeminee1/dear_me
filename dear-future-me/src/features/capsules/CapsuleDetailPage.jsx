import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  createOpenedPhotoUrls,
  fetchCapsuleSummary,
  openCapsule,
  updateGoalCompletion,
} from './capsuleReadService.js'

const kinds = {
  letter: '나에게 보내는 편지',
  goal: '목표 타임캡슐',
  memory: '추억 타임캡슐',
  birthday: '생일 타임캡슐',
}

function formatDate(value) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : '타임캡슐을 불러오지 못했습니다.'
}

function CapsuleDetailPage() {
  const { capsuleId } = useParams()
  return <CapsuleDetail key={capsuleId} capsuleId={capsuleId} />
}

function CapsuleDetail({ capsuleId }) {
  const [capsule, setCapsule] = useState(null)
  const [contents, setContents] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isChecking, setIsChecking] = useState(false)
  const [isOpening, setIsOpening] = useState(false)
  const [now, setNow] = useState(0)
  const [pageError, setPageError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [goalError, setGoalError] = useState('')
  const [updatingGoals, setUpdatingGoals] = useState(() => new Set())
  const openingRequestRef = useRef(false)

  const revealCapsule = useCallback(async (animate) => {
    if (openingRequestRef.current) return

    openingRequestRef.current = true
    setIsChecking(true)
    setPageError('')

    try {
      const openedCapsule = await openCapsule(capsuleId)
      setCapsule((current) => ({
        ...(current ?? openedCapsule.capsule),
        ...openedCapsule.capsule,
      }))

      if (animate) setIsOpening(true)

      let photoUrls = []
      let photoLoadError = ''
      if (openedCapsule.photos.length > 0) {
        try {
          photoUrls = await createOpenedPhotoUrls(openedCapsule.photos)
        } catch (error) {
          photoLoadError = getErrorMessage(error)
        }
      }

      if (animate) {
        await new Promise((resolve) => window.setTimeout(resolve, 850))
      }

      setContents({ ...openedCapsule, photos: photoUrls })
      setPhotoError(photoLoadError)
    } catch (error) {
      setPageError(getErrorMessage(error))
    } finally {
      setIsOpening(false)
      setIsChecking(false)
      openingRequestRef.current = false
    }
  }, [capsuleId])

  useEffect(() => {
    let isMounted = true

    fetchCapsuleSummary(capsuleId)
      .then(async (summary) => {
        if (!isMounted) return
        setCapsule(summary)
        setIsLoading(false)

        if (summary.status === 'opened') {
          await revealCapsule(false)
        }
      })
      .catch((error) => {
        if (!isMounted) return
        setPageError(getErrorMessage(error))
        setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [capsuleId, revealCapsule])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  async function handleGoalChange(goal) {
    const nextValue = !goal.is_completed
    setGoalError('')
    setUpdatingGoals((current) => new Set(current).add(goal.id))

    try {
      await updateGoalCompletion(capsuleId, goal.id, nextValue)
      setContents((current) => ({
        ...current,
        goals: current.goals.map((item) => (
          item.id === goal.id ? { ...item, is_completed: nextValue } : item
        )),
      }))
    } catch (error) {
      setGoalError(getErrorMessage(error))
    } finally {
      setUpdatingGoals((current) => {
        const next = new Set(current)
        next.delete(goal.id)
        return next
      })
    }
  }

  if (isLoading) {
    return <div className="capsule-detail-feedback" role="status">타임캡슐 정보를 확인하고 있어요.</div>
  }

  if (!capsule) {
    return (
      <section className="capsule-detail-feedback error" role="alert">
        <p>{pageError}</p>
        <Link className="secondary-link" to="/capsules">나의 타임캡슐로 돌아가기</Link>
      </section>
    )
  }

  const isReadyToOpen = capsule.status === 'locked'
    && now > 0
    && Date.parse(capsule.opens_at) <= now
  const completedGoals = contents?.goals.filter((goal) => goal.is_completed).length ?? 0
  const totalGoals = contents?.goals.length ?? 0

  return (
    <section className={`capsule-detail theme-${capsule.theme}`} aria-labelledby="capsule-detail-title">
      <Link className="capsule-back-link" to="/capsules">← 나의 타임캡슐</Link>
      <header className="capsule-detail-heading">
        <p className="eyebrow"><span aria-hidden="true">✦</span> {kinds[capsule.kind] ?? 'TIME CAPSULE'}</p>
        <h1 id="capsule-detail-title">{capsule.title}</h1>
        <p>개봉 예정 · <time dateTime={capsule.opens_at}>{formatDate(capsule.opens_at)}</time></p>
      </header>

      {capsule.status === 'draft' && (
        <div className="capsule-locked-panel">
          <div className="closed-envelope" aria-hidden="true"><span>⌑</span></div>
          <h2>아직 봉인되지 않은 타임캡슐이에요.</h2>
          <p>작성 화면에서 내용을 마무리하고 봉인해주세요.</p>
        </div>
      )}

      {capsule.status === 'locked' && !contents && (
        <div className={`capsule-locked-panel${isOpening ? ' opening' : ''}`}>
          <div className={`closed-envelope${isOpening ? ' is-opening' : ''}`} aria-hidden="true">
            <span>⌑</span>
          </div>
          <p className="capsule-lock-state">
            {isChecking
              ? '서버에서 개봉 시각을 확인하고 있어요.'
              : isReadyToOpen
                ? '기다리던 날이 왔어요.'
                : '당신이 정한 날까지 편지를 지켜주고 있어요.'}
          </p>
          <h2>
            {isReadyToOpen ? '이제 과거의 나를 만날 수 있어요.' : '타임캡슐이 봉인되어 있어요.'}
          </h2>
          {!isReadyToOpen && (
            <p>개봉일이 되면 이곳에서 편지를 열 수 있습니다.</p>
          )}
          {isReadyToOpen && (
            <button
              className="primary-link open-capsule-button"
              type="button"
              onClick={() => revealCapsule(true)}
              disabled={isChecking || isOpening}
            >
              {isChecking ? '개봉 가능 여부 확인 중...' : '타임캡슐 열기'}
            </button>
          )}
          {pageError && <p className="capsule-inline-error" role="alert">{pageError}</p>}
        </div>
      )}

      {capsule.status === 'opened' && !contents && !pageError && (
        <div className="capsule-detail-feedback" role="status">개봉한 편지를 안전하게 불러오고 있어요.</div>
      )}

      {pageError && !contents && capsule.status !== 'locked' && (
        <p className="capsule-inline-error" role="alert">{pageError}</p>
      )}

      {pageError && contents && <p className="capsule-inline-error" role="alert">{pageError}</p>}

      {contents && (
        <div className={`opened-capsule-content${isOpening ? ' content-opening' : ''}`}>
          <article className="opened-letter">
            <p className="letter-eyebrow">A LETTER FROM YOUR PAST SELF</p>
            <p className="opened-letter-body">{contents.letter_body}</p>
            {contents.mood && <p className="opened-mood">그날의 기분 · {contents.mood}</p>}
          </article>

          {contents.photos.length > 0 && (
            <section className="opened-section" aria-labelledby="opened-photos-title">
              <div className="opened-section-heading">
                <p className="eyebrow"><span aria-hidden="true">✦</span> LITTLE MEMORIES</p>
                <h2 id="opened-photos-title">그날의 장면</h2>
              </div>
              <div className="opened-photo-grid">
                {contents.photos.map((photo, index) => (
                  <figure className="opened-photo" key={photo.id}>
                    <img src={photo.signedUrl} alt={`타임캡슐에 담긴 추억 ${index + 1}`} />
                    <figcaption>그날의 추억 {index + 1}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
          {photoError && <p className="capsule-inline-error" role="alert">{photoError}</p>}

          {contents.questions.length > 0 && (
            <section className="opened-section questions-section" aria-labelledby="opened-questions-title">
              <div className="opened-section-heading">
                <p className="eyebrow"><span aria-hidden="true">✦</span> QUESTIONS FOR THE FUTURE</p>
                <h2 id="opened-questions-title">그때의 내가 궁금했던 것</h2>
              </div>
              <ol className="opened-question-list">
                {contents.questions.map((question) => (
                  <li key={question.id}>{question.question}</li>
                ))}
              </ol>
            </section>
          )}

          {totalGoals > 0 && (
            <section className="opened-section goals-section" aria-labelledby="opened-goals-title">
              <div className="opened-section-heading">
                <p className="eyebrow"><span aria-hidden="true">✦</span> GROWING, LITTLE BY LITTLE</p>
                <h2 id="opened-goals-title">그때의 나와 약속한 목표</h2>
                <p>{completedGoals} / {totalGoals}개 달성 · {Math.round((completedGoals / totalGoals) * 100)}%</p>
              </div>
              <progress
                className="goal-progress"
                value={completedGoals}
                max={totalGoals}
                aria-label={`목표 달성률 ${Math.round((completedGoals / totalGoals) * 100)}퍼센트`}
              />
              <ul className="opened-goal-list">
                {contents.goals.map((goal) => (
                  <li className={goal.is_completed ? 'goal-completed' : ''} key={goal.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={goal.is_completed}
                        disabled={updatingGoals.has(goal.id)}
                        onChange={() => handleGoalChange(goal)}
                      />
                      <span>{goal.goal}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {goalError && <p className="capsule-inline-error" role="alert">{goalError}</p>}
            </section>
          )}
          <p className="opened-date-note">
            봉인한 날 · <time dateTime={capsule.sealed_at ?? capsule.created_at}>
              {formatDate(capsule.sealed_at ?? capsule.created_at)}
            </time>
          </p>
        </div>
      )}
    </section>
  )
}

export default CapsuleDetailPage
