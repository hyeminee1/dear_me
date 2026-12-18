import { Link, useLocation } from 'react-router-dom'

function PlaceholderPage({ title, description }) {
  const { pathname } = useLocation()

  return (
    <section className="placeholder-page" aria-labelledby="page-title">
      <p className="eyebrow"><span aria-hidden="true">✦</span> DEAR FUTURE ME</p>
      <h1 id="page-title">{title}</h1>
      <p className="placeholder-description">{description}</p>
      <div className="page-status" role="status">
        <span className="status-dot" aria-hidden="true" />
        이 화면은 다음 개발 단계에서 기능과 연결됩니다.
      </div>
      <p className="route-hint">현재 경로: <code>{pathname}</code></p>
      <Link className="secondary-link back-link" to="/">홈으로 돌아가기</Link>
    </section>
  )
}

export default PlaceholderPage
