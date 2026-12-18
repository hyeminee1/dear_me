import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <section className="placeholder-page" aria-labelledby="not-found-title">
      <p className="eyebrow"><span aria-hidden="true">✦</span> LOST IN TIME</p>
      <h1 id="not-found-title">편지를 찾을 수 없어요.</h1>
      <p className="placeholder-description">주소를 확인하거나 홈으로 돌아가 다시 찾아주세요.</p>
      <Link className="primary-link back-link" to="/">홈으로 돌아가기</Link>
    </section>
  )
}

export default NotFoundPage
