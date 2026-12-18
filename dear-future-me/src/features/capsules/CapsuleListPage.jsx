import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCapsules } from './capsuleReadService.js'
import { getDdayLabel } from './capsuleDate.js'

const filters = [
  { value: 'all', label: '전체' },
  { value: 'locked', label: '잠긴 타임캡슐' },
  { value: 'ready', label: '개봉 가능' },
  { value: 'opened', label: '개봉한 타임캡슐' },
]

const kinds = {
  letter: '나에게 보내는 편지',
  goal: '목표 타임캡슐',
  memory: '추억 타임캡슐',
  birthday: '생일 타임캡슐',
}

function getCapsuleState(capsule, now) {
  if (capsule.status === 'opened') return 'opened'
  if (capsule.status === 'draft') return 'draft'
  return now > 0 && Date.parse(capsule.opens_at) <= now ? 'ready' : 'locked'
}

function getDateLabel(capsule, capsuleState, now) {
  if (capsuleState === 'opened') return '개봉 완료'
  if (capsuleState === 'draft') return '작성 중'
  if (!now) return '개봉일 확인 중'

  return getDdayLabel(capsule.opens_at, now)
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
  return error instanceof Error ? error.message : '타임캡슐 목록을 불러오지 못했습니다.'
}

function CapsuleListPage() {
  const [capsules, setCapsules] = useState([])
  const [filter, setFilter] = useState('all')
  const [now, setNow] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let isMounted = true

    fetchCapsules()
      .then((data) => {
        if (!isMounted) return
        setCapsules(data)
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setErrorMessage(getErrorMessage(error))
        setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const counts = {
    all: capsules.length,
    locked: capsules.filter((capsule) => getCapsuleState(capsule, now) === 'locked').length,
    ready: capsules.filter((capsule) => getCapsuleState(capsule, now) === 'ready').length,
    opened: capsules.filter((capsule) => getCapsuleState(capsule, now) === 'opened').length,
  }
  const filteredCapsules = capsules.filter((capsule) => {
    const state = getCapsuleState(capsule, now)
    return filter === 'all' || state === filter
  })

  return (
    <section className="capsule-list-page" aria-labelledby="capsule-list-title">
      <header className="capsule-list-heading">
        <div>
          <p className="eyebrow"><span aria-hidden="true">✦</span> YOUR LITTLE TIME CAPSULES</p>
          <h1 id="capsule-list-title">나의 타임캡슐</h1>
          <p>오늘의 마음을 담은 편지들이 이곳에 모여 있어요.</p>
        </div>
        <Link className="primary-link" to="/capsules/new">새 타임캡슐 만들기</Link>
      </header>

      <div className="capsule-filter-tabs" role="group" aria-label="타임캡슐 상태 필터">
        {filters.map((item) => (
          <button
            className={filter === item.value ? 'capsule-filter active' : 'capsule-filter'}
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
          >
            {item.label}
            <span>{counts[item.value]}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="capsule-list-feedback" role="status">타임캡슐을 불러오고 있어요.</div>
      ) : errorMessage ? (
        <div className="capsule-list-feedback error" role="alert">{errorMessage}</div>
      ) : filteredCapsules.length === 0 ? (
        <div className="capsule-empty">
          <span className="empty-envelope" aria-hidden="true">✉</span>
          <h2>{capsules.length === 0 ? '아직 도착한 편지가 없어요.' : '이 상태의 타임캡슐이 없어요.'}</h2>
          <p>
            {capsules.length === 0
              ? '미래의 나에게 보낼 첫 번째 편지를 만들어보세요.'
              : '다른 탭에서 타임캡슐을 확인해보세요.'}
          </p>
          {capsules.length === 0 && (
            <Link className="primary-link" to="/capsules/new">편지 쓰기</Link>
          )}
        </div>
      ) : (
        <div className="capsule-card-grid">
          {filteredCapsules.map((capsule) => {
            const state = getCapsuleState(capsule, now)

            return (
              <Link
                className={`capsule-card theme-${capsule.theme}`}
                key={capsule.id}
                to={`/capsules/${capsule.id}`}
              >
                <div className="capsule-card-top">
                  <span className="capsule-type">{kinds[capsule.kind] ?? '타임캡슐'}</span>
                  <span className={`capsule-status ${state}`}>
                    {state === 'opened'
                      ? '개봉 완료'
                      : state === 'ready'
                        ? '열어볼 수 있어요'
                        : state === 'draft'
                          ? '작성 중'
                          : '봉인 중'}
                  </span>
                </div>
                <h2>{capsule.title}</h2>
                <dl>
                  <div>
                    <dt>작성</dt>
                    <dd><time dateTime={capsule.created_at}>{formatDate(capsule.created_at)}</time></dd>
                  </div>
                  <div>
                    <dt>개봉</dt>
                    <dd><time dateTime={capsule.opens_at}>{formatDate(capsule.opens_at)}</time></dd>
                  </div>
                </dl>
                <div className="capsule-card-footer">
                  <span className={`capsule-countdown ${state}`}>{getDateLabel(capsule, state, now)}</span>
                  <span className="capsule-theme-name">테마 · {capsule.theme}</span>
                  <span aria-hidden="true">→</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default CapsuleListPage
