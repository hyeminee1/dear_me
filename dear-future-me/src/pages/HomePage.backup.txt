import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/useAuth.js'
import { fetchCapsules } from '../features/capsules/capsuleReadService.js'
import { getDdayLabel } from '../features/capsules/capsuleDate.js'

const kinds = {
  letter: '나에게 보내는 편지',
  goal: '목표 타임캡슐',
  memory: '추억 타임캡슐',
  birthday: '생일 타임캡슐',
}
const emptyCapsules = []

function formatOpeningDate(value) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function HomePage() {
  const { user } = useAuth()
  const userId = user?.id
  const [capsuleResult, setCapsuleResult] = useState({
    userId: '',
    refreshKey: -1,
    capsules: [],
    error: '',
  })
  const [refreshKey, setRefreshKey] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!userId) return undefined

    let isMounted = true

    fetchCapsules()
      .then((data) => {
        if (!isMounted) return
        setCapsuleResult({ userId, refreshKey, capsules: data, error: '' })
      })
      .catch((error) => {
        if (!isMounted) return
        setCapsuleResult({
          userId,
          refreshKey,
          capsules: [],
          error: error instanceof Error
            ? error.message
            : '타임캡슐 통계를 불러오지 못했습니다.',
        })
      })

    return () => {
      isMounted = false
    }
  }, [userId, refreshKey])

  const hasLoadedCurrentUser = capsuleResult.userId === userId
    && capsuleResult.refreshKey === refreshKey
  const capsules = hasLoadedCurrentUser ? capsuleResult.capsules : emptyCapsules
  const capsuleError = hasLoadedCurrentUser ? capsuleResult.error : ''
  const isLoadingCapsules = Boolean(userId) && !hasLoadedCurrentUser

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const capsuleStats = useMemo(() => {
    const sealedCapsules = capsules.filter((capsule) => capsule.status !== 'draft')
    const lockedCapsules = sealedCapsules
      .filter((capsule) => capsule.status === 'locked')
      .sort((first, second) => Date.parse(first.opens_at) - Date.parse(second.opens_at))

    return {
      total: sealedCapsules.length,
      locked: lockedCapsules.length,
      opened: sealedCapsules.filter((capsule) => capsule.status === 'opened').length,
      nearest: lockedCapsules[0] ?? null,
    }
  }, [capsules])

  return (
    <div className="home-page">
      <section className="intro" aria-labelledby="welcome-title">
        <div className="intro-copy">
          <p className="eyebrow"><span aria-hidden="true">✦</span> A LITTLE NOTE THROUGH TIME</p>
          <h1 id="welcome-title">
            미래의 당신은,
            <br />
            <span>오늘의 당신을</span>
            <br />
            기억하고 있을까요?
          </h1>
          <p className="description">
            지금의 마음과 소중한 순간을 담아보세요.
            <br className="desktop-break" />
            시간이 흐른 뒤, 잊고 있던 나를 다시 만날 수 있습니다.
          </p>
          <div className="home-actions">
            <Link className="primary-link" to="/capsules/new">미래의 나에게 편지 쓰기</Link>
            <Link className="secondary-link" to="/capsules">나의 타임캡슐 보기</Link>
          </div>
        </div>

        <div className="letter-scene" aria-label="미래의 나에게 보내는 편지를 표현한 일러스트">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="sparkle sparkle-one" aria-hidden="true">✳</div>
          <div className="sparkle sparkle-two" aria-hidden="true">✦</div>
          <div className="envelope">
            <div className="envelope-back" />
            <div className="letter">
              <span className="letter-date">FOR A FUTURE DAY</span>
              <span className="letter-line letter-line-long" />
              <span className="letter-line" />
              <span className="letter-line letter-line-short" />
              <span className="letter-heart" aria-hidden="true">♡</span>
            </div>
            <div className="envelope-front" />
            <div className="envelope-flap" />
            <div className="seal" aria-hidden="true">d</div>
          </div>
          <p className="scene-caption">open when the time is right</p>
        </div>
      </section>

      {user && (
        <section className="home-capsule-dashboard" aria-labelledby="home-dashboard-title">
          <div className="home-dashboard-heading">
            <div>
              <p className="eyebrow"><span aria-hidden="true">✦</span> YOUR TIME CAPSULES</p>
              <h2 id="home-dashboard-title">나의 시간 우체통</h2>
            </div>
            <Link to="/capsules">모두 보기 <span aria-hidden="true">→</span></Link>
          </div>

          {isLoadingCapsules ? (
            <p className="home-dashboard-message" role="status">나의 타임캡슐을 불러오고 있어요.</p>
          ) : capsuleError ? (
            <div className="home-dashboard-message error" role="alert">
              <p>{capsuleError}</p>
              <button type="button" onClick={() => setRefreshKey((key) => key + 1)}>
                다시 불러오기
              </button>
            </div>
          ) : (
            <>
              <dl className="home-capsule-stats">
                <div>
                  <dt>전체 캡슐</dt>
                  <dd>{capsuleStats.total}</dd>
                </div>
                <div>
                  <dt>잠긴 캡슐</dt>
                  <dd>{capsuleStats.locked}</dd>
                </div>
                <div>
                  <dt>개봉한 캡슐</dt>
                  <dd>{capsuleStats.opened}</dd>
                </div>
              </dl>

              {capsuleStats.nearest ? (
                <Link
                  className="home-next-capsule"
                  to={`/capsules/${capsuleStats.nearest.id}`}
                >
                  <span className="home-next-icon" aria-hidden="true">✉</span>
                  <span className="home-next-copy">
                    <span className="home-next-label">가장 가까운 개봉일 · {getDdayLabel(capsuleStats.nearest.opens_at, now)}</span>
                    <strong>{capsuleStats.nearest.title}</strong>
                    <span>{kinds[capsuleStats.nearest.kind] ?? '타임캡슐'} · {formatOpeningDate(capsuleStats.nearest.opens_at)}</span>
                  </span>
                  <span className="home-next-arrow" aria-hidden="true">→</span>
                </Link>
              ) : (
                <div className="home-next-empty">
                  <p>
                    {capsuleStats.total
                      ? '앞으로 열릴 타임캡슐이 없어요. 개봉한 편지를 추억 보관함에서 만나보세요.'
                      : '아직 봉인한 타임캡슐이 없어요. 미래의 나에게 첫 편지를 보내보세요.'}
                  </p>
                  <Link to={capsuleStats.total ? '/memories' : '/capsules/new'}>
                    {capsuleStats.total ? '추억 보관함 보기' : '편지 쓰기'}
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="home-note-section" aria-labelledby="keepsake-title">
        <div className="section-heading">
          <p className="eyebrow"><span aria-hidden="true">✦</span> A PLACE FOR YOUR MOMENTS</p>
          <h2 id="keepsake-title">오늘의 나를, 어떤 모습으로 남겨둘까요?</h2>
          <p>마음 한 조각부터 오래 간직하고 싶은 순간까지 차곡차곡 담아보세요.</p>
        </div>
        <div className="feature-grid">
          <article className="feature-card">
            <span className="feature-number">01</span>
            <h3>오늘의 마음</h3>
            <p>지금 느끼는 감정과 미래의 나에게 꼭 전하고 싶은 말을 적어보세요.</p>
            <span className="feature-label">A LETTER TO YOURSELF</span>
          </article>
          <article className="feature-card">
            <span className="feature-number">02</span>
            <h3>작은 다짐과 질문</h3>
            <p>이루고 싶은 목표와 시간이 지난 뒤 답을 듣고 싶은 질문을 남겨요.</p>
            <span className="feature-label">HOPES & QUESTIONS</span>
          </article>
          <article className="feature-card">
            <span className="feature-number">03</span>
            <h3>잊고 싶지 않은 장면</h3>
            <p>사진과 함께 지금의 소중한 순간을 나만의 추억으로 보관해요.</p>
            <span className="feature-label">LITTLE MEMORIES</span>
          </article>
        </div>
      </section>

      <section className="home-steps-section" aria-labelledby="steps-title">
        <div className="section-heading">
          <p className="eyebrow"><span aria-hidden="true">✦</span> A LETTER THROUGH TIME</p>
          <h2 id="steps-title">시간을 건너, 다시 만나는 마음</h2>
        </div>
        <ol className="steps-grid">
          <li className="step-card">
            <span className="step-number">01</span>
            <h3>마음을 담아요</h3>
            <p>편지와 사진, 목표를 골라 지금의 나를 기록합니다.</p>
          </li>
          <li className="step-card">
            <span className="step-number">02</span>
            <h3>열어볼 날을 정해요</h3>
            <p>다시 만나고 싶은 미래의 날짜를 정하고 타임캡슐을 봉인합니다.</p>
          </li>
          <li className="step-card">
            <span className="step-number">03</span>
            <h3>그날의 나를 만나요</h3>
            <p>정해둔 날이 오면 과거의 마음과 지금의 나를 이어봅니다.</p>
          </li>
        </ol>
      </section>

      <section className="closing-note" aria-labelledby="closing-title">
        <span className="closing-star" aria-hidden="true">✳</span>
        <p className="eyebrow">YOUR STORY IS WORTH KEEPING</p>
        <h2 id="closing-title">언젠가 다시 읽을 오늘을 남겨보세요.</h2>
        <Link className="primary-link" to="/capsules/new">첫 번째 편지 시작하기</Link>
      </section>
    </div>
  )
}

export default HomePage
