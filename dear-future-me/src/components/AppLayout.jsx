import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Brand from './Brand.jsx'
import { useAuth } from '../features/auth/useAuth.js'
import { signOut } from '../features/auth/authService.js'

const navigation = [
  { to: '/capsules/new', label: '편지 쓰기' },
  { to: '/capsules', label: '나의 타임캡슐', end: true },
  { to: '/memories', label: '추억 보관함' },
  { to: '/questions', label: '미래에게 질문' },
]

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return null
}

function AppLayout() {
  const { isLoading, user } = useAuth()
  const navigate = useNavigate()
  const [accountError, setAccountError] = useState('')

  async function handleSignOut() {
    setAccountError('')

    try {
      await signOut()
      navigate('/', { replace: true })
    } catch (error) {
      setAccountError(
        error instanceof Error ? error.message : '로그아웃하지 못했습니다. 다시 시도해주세요.',
      )
    }
  }

  return (
    <div className="site-shell">
      <ScrollToTop />
      <header className="site-header">
        <Brand />
        <nav className="site-nav" aria-label="주요 메뉴">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="account-nav">
          {isLoading ? (
            <span className="account-loading" role="status">확인 중...</span>
          ) : user ? (
            <>
              <Link className="user-email" to="/mypage">{user.email}</Link>
              <button className="logout-button" type="button" onClick={handleSignOut}>
                로그아웃
              </button>
            </>
          ) : (
            <>
              <Link className="login-link" to="/login">로그인</Link>
              <Link className="signup-link" to="/signup">시작하기</Link>
            </>
          )}
        </div>
      </header>
      {accountError && <p className="account-error" role="alert">{accountError}</p>}

      <main className="site-content">
        <Outlet />
      </main>

      <footer className="site-footer">
        <span>Dear Future Me</span>
        <span className="footer-divider" aria-hidden="true">·</span>
        <span>오늘의 나를 오래도록 기억하는 방법</span>
      </footer>
    </div>
  )
}

export default AppLayout
