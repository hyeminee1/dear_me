import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCapsules } from '../capsules/capsuleReadService.js'

const kinds = [
  { value: 'letter', label: '나에게 보내는 편지' },
  { value: 'goal', label: '목표 타임캡슐' },
  { value: 'memory', label: '추억 타임캡슐' },
  { value: 'birthday', label: '생일 타임캡슐' },
]

const sortOptions = [
  { value: 'newest', label: '최신순' },
  { value: 'oldest', label: '오래된 순' },
  { value: 'opened', label: '개봉 날짜순' },
]

const emptyRequest = { attempt: -1, capsules: [], error: '' }
const emptyCapsules = []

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
  return error instanceof Error ? error.message : '추억 보관함을 불러오지 못했습니다.'
}

function sortMemories(capsules, sortOrder) {
  const sorted = [...capsules]
  const field = sortOrder === 'opened' ? 'opened_at' : 'created_at'
  const direction = sortOrder === 'oldest' ? 1 : -1

  return sorted.sort((first, second) => (
    (Date.parse(first[field]) - Date.parse(second[field])) * direction
  ))
}

function MemoryArchivePage() {
  const [sortOrder, setSortOrder] = useState('newest')
  const [kindFilter, setKindFilter] = useState('all')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [request, setRequest] = useState(emptyRequest)
  const hasLoaded = request.attempt === loadAttempt
  const openedCapsules = hasLoaded ? request.capsules : emptyCapsules
  const errorMessage = hasLoaded ? request.error : ''
  const isLoading = !hasLoaded

  useEffect(() => {
    let isMounted = true

    fetchCapsules()
      .then((data) => {
        if (!isMounted) return
        setRequest({
          attempt: loadAttempt,
          capsules: data.filter((capsule) => capsule.status === 'opened'),
          error: '',
        })
      })
      .catch((error) => {
        if (!isMounted) return
        setRequest({
          attempt: loadAttempt,
          capsules: [],
          error: getErrorMessage(error),
        })
      })

    return () => {
      isMounted = false
    }
  }, [loadAttempt])

  const filteredCapsules = useMemo(() => {
    const filtered = kindFilter === 'all'
      ? openedCapsules
      : openedCapsules.filter((capsule) => capsule.kind === kindFilter)

    return sortMemories(filtered, sortOrder)
  }, [kindFilter, openedCapsules, sortOrder])

  const counts = useMemo(() => ({
    all: openedCapsules.length,
    ...Object.fromEntries(kinds.map(({ value }) => [
      value,
      openedCapsules.filter((capsule) => capsule.kind === value).length,
    ])),
  }), [openedCapsules])

  return (
    <section className="memory-archive-page" aria-labelledby="memory-archive-title">
      <header className="capsule-list-heading">
        <div>
          <p className="eyebrow"><span aria-hidden="true">✦</span> YOUR MEMORY ARCHIVE</p>
          <h1 id="memory-archive-title">추억 보관함</h1>
          <p>다시 만난 마음과 그날의 순간을 천천히 돌아보세요.</p>
        </div>
        <Link className="secondary-link" to="/capsules">나의 타임캡슐 보기</Link>
      </header>

      <div className="memory-archive-controls">
        <div className="memory-kind-filters" role="group" aria-label="타임캡슐 종류 필터">
          <button
            className={kindFilter === 'all' ? 'capsule-filter active' : 'capsule-filter'}
            type="button"
            aria-pressed={kindFilter === 'all'}
            onClick={() => setKindFilter('all')}
          >
            전체 <span>{counts.all}</span>
          </button>
          {kinds.map((kind) => (
            <button
              className={kindFilter === kind.value ? 'capsule-filter active' : 'capsule-filter'}
              key={kind.value}
              type="button"
              aria-pressed={kindFilter === kind.value}
              onClick={() => setKindFilter(kind.value)}
            >
              {kind.label} <span>{counts[kind.value]}</span>
            </button>
          ))}
        </div>

        <label className="memory-sort">
          <span>정렬</span>
          <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {isLoading ? (
        <div className="capsule-list-feedback" role="status">추억을 하나씩 꺼내고 있어요.</div>
      ) : errorMessage ? (
        <div className="capsule-list-feedback error" role="alert">
          <p>{errorMessage}</p>
          <button
            className="secondary-link memory-retry-button"
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
          >
            다시 불러오기
          </button>
        </div>
      ) : filteredCapsules.length === 0 ? (
        <div className="capsule-empty">
          <span className="empty-envelope" aria-hidden="true">✉</span>
          <h2>{openedCapsules.length === 0 ? '아직 다시 만난 편지가 없어요.' : '이 종류의 추억은 아직 없어요.'}</h2>
          <p>
            {openedCapsules.length === 0
              ? '타임캡슐을 개봉하면 이곳에서 소중한 기록을 다시 볼 수 있어요.'
              : '다른 종류를 선택해 추억을 확인해보세요.'}
          </p>
          {openedCapsules.length === 0 && (
            <Link className="primary-link" to="/capsules">타임캡슐 확인하기</Link>
          )}
        </div>
      ) : (
        <div className="capsule-card-grid">
          {filteredCapsules.map((capsule) => {
            const kindLabel = kinds.find((kind) => kind.value === capsule.kind)?.label ?? '타임캡슐'
            const openedAt = capsule.opened_at ?? capsule.opens_at

            return (
              <Link
                className={`capsule-card memory-card theme-${capsule.theme}`}
                key={capsule.id}
                to={`/capsules/${capsule.id}`}
              >
                <div className="capsule-card-top">
                  <span className="capsule-type">{kindLabel}</span>
                  <span className="capsule-status opened">개봉 완료</span>
                </div>
                <h2>{capsule.title}</h2>
                <dl>
                  <div>
                    <dt>작성</dt>
                    <dd><time dateTime={capsule.created_at}>{formatDate(capsule.created_at)}</time></dd>
                  </div>
                  <div>
                    <dt>개봉</dt>
                    <dd><time dateTime={openedAt}>{formatDate(openedAt)}</time></dd>
                  </div>
                </dl>
                <div className="capsule-card-footer">
                  <span className="capsule-countdown opened">그날의 편지 다시 보기</span>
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

export default MemoryArchivePage
