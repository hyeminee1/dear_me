import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './useAuth.js'

import {
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
  updatePassword,
} from './authService.js'

import { supabaseSetupMessage } from '../../lib/supabaseClient.js'

const GUEST_RESUME_KEY = 'dear-future-me:resume-guest-draft'

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : '요청을 완료하지 못했습니다. 다시 시도해주세요.'
}

function getRedirectPath(location) {
  const requestedPath = location.state?.from?.pathname

  if (
    typeof requestedPath === 'string'
    && requestedPath.startsWith('/')
    && !requestedPath.startsWith('//')
    && !requestedPath.includes('\\')
  ) {
    return requestedPath
  }

  try {
    if (
      window.sessionStorage.getItem(GUEST_RESUME_KEY) === '1'
    ) {
      return '/capsules/new'
    }
  } catch {
    // 저장소 접근이 제한되면 홈으로 이동합니다.
  }

  return '/'
}

function AuthPage() {
  const {
    authEvent,
    initializationError,
    isConfigured,
    isLoading,
    user,
  } = useAuth()

  const location = useLocation()
  const navigate = useNavigate()

  const mode = location.pathname.replace(/^\//, '')

  const isSignup = mode === 'signup'
  const isReset = mode === 'reset-password'
  const isRecovery =
    isReset && authEvent === 'PASSWORD_RECOVERY'

  const redirectPath = getRedirectPath(location)

  const returnState = {
    from: {
      pathname: redirectPath,
    },
  }

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (user && !isReset) {
      navigate(redirectPath, { replace: true })
    }
  }, [user, isReset, navigate, redirectPath])

  async function handleSubmit(event) {
    event.preventDefault()

    setErrorMessage('')
    setSuccessMessage('')

    if ((isSignup || isRecovery) && password.length < 8) {
      setErrorMessage('비밀번호는 8자 이상 입력해주세요.')
      return
    }

    if (
      (isSignup || isRecovery)
      && password !== confirmPassword
    ) {
      setErrorMessage('비밀번호가 서로 일치하지 않습니다.')
      return
    }

    setIsSubmitting(true)

    try {
      if (isRecovery) {
        await updatePassword(password)

        setSuccessMessage(
          '비밀번호를 변경했습니다. 새 비밀번호로 로그인해주세요.',
        )

        setPassword('')
        setConfirmPassword('')
      } else if (isReset) {
        await sendPasswordReset(email)

        setSuccessMessage(
          '비밀번호 재설정 링크를 이메일로 보냈습니다.',
        )
      } else if (isSignup) {
        const { session: newSession } =
          await signUpWithEmail(email, password)

        if (newSession) {
          navigate(redirectPath, { replace: true })
        } else {
          setSuccessMessage(
            '가입 확인 링크를 이메일로 보냈습니다. 메일함을 확인해주세요.',
          )
        }
      } else {
        await signInWithEmail(email, password)

        navigate(redirectPath, { replace: true })
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const title = isRecovery
    ? '새 비밀번호 설정'
    : isReset
      ? '비밀번호 재설정'
      : isSignup
        ? '회원가입'
        : '다시 만나서 반가워요'

  const description = isRecovery
    ? '새로운 비밀번호를 설정해주세요.'
    : isReset
      ? '가입한 이메일로 재설정 링크를 보내드릴게요.'
      : isSignup
        ? '미래의 나에게 편지를 보낼 계정을 만들어보세요.'
        : '오늘의 기록을 이어서 만나보세요.'

  return (
    <section
      className="auth-page"
      aria-labelledby="auth-title"
    >
      <div className="auth-card">
        <div
          className="auth-mark"
          aria-hidden="true"
        >
          d
        </div>

        <p className="eyebrow">
          <span aria-hidden="true">✦</span>
          DEAR FUTURE ME
        </p>

        <h1 id="auth-title">
          {title}
        </h1>

        <p className="auth-description">
          {description}
        </p>

        {redirectPath === '/capsules/new' && !isReset && (
          <div className="auth-notice" role="status">
            <strong>
              작성 중이던 편지를 이어서 완성할 수 있어요.
            </strong>

            <span>
              로그인 후 편지 작성 화면으로 돌아갑니다.
            </span>
          </div>
        )}

        {!isConfigured && (
          <div className="auth-notice" role="status">
            <strong>
              Supabase 설정이 필요합니다.
            </strong>

            <span>{supabaseSetupMessage}</span>

            <span>
              프로젝트 루트에 .env 파일을 만들고
              .env.example의 항목을 채운 뒤
              개발 서버를 다시 시작하세요.
            </span>
          </div>
        )}

        {initializationError && (
          <div
            className="auth-message error"
            role="alert"
          >
            {initializationError}
          </div>
        )}

        <form
          className="auth-form"
          onSubmit={handleSubmit}
        >
          {!isRecovery && (
            <label className="auth-field">
              <span>이메일</span>

              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                required
              />
            </label>
          )}

          {!isReset && (
            <label className="auth-field">
              <span>
                {isRecovery
                  ? '새 비밀번호'
                  : '비밀번호'}
              </span>

              <input
                type="password"
                name="password"
                autoComplete={
                  isSignup || isRecovery
                    ? 'new-password'
                    : 'current-password'
                }
                placeholder={
                  isSignup || isRecovery
                    ? '8자 이상 입력해주세요'
                    : '비밀번호를 입력해주세요'
                }
                minLength={
                  isSignup || isRecovery ? 8 : undefined
                }
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                required
              />
            </label>
          )}

          {(isSignup || isRecovery) && (
            <label className="auth-field">
              <span>비밀번호 확인</span>

              <input
                type="password"
                name="confirm-password"
                autoComplete="new-password"
                placeholder="비밀번호를 한 번 더 입력해주세요"
                minLength={8}
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                required
              />
            </label>
          )}

          {errorMessage && (
            <div
              className="auth-message error"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              className="auth-message success"
              role="status"
            >
              {successMessage}
            </div>
          )}

          <button
            className="auth-submit"
            type="submit"
            disabled={isSubmitting || isLoading}
          >
            {isSubmitting
              ? '잠시만 기다려주세요...'
              : isRecovery
                ? '비밀번호 변경하기'
                : isReset
                  ? '재설정 링크 보내기'
                  : isSignup
                    ? '이메일로 가입하기'
                    : '로그인'}
          </button>
        </form>

        <div className="auth-links">
          {isReset ? (
            <Link
              to="/login"
              state={returnState}
            >
              로그인으로 돌아가기
            </Link>
          ) : isSignup ? (
            <p>
              이미 계정이 있나요?{' '}
              <Link
                to="/login"
                state={returnState}
              >
                로그인
              </Link>
            </p>
          ) : (
            <>
              <Link
                to="/reset-password"
                state={returnState}
              >
                비밀번호를 잊으셨나요?
              </Link>

              <p>
                아직 계정이 없나요?{' '}
                <Link
                  to="/signup"
                  state={returnState}
                >
                  회원가입
                </Link>
              </p>
            </>
          )}
        </div>
      </div>

      <p className="auth-footnote">
        당신의 오늘이 미래의 선물이 되도록.
      </p>
    </section>
  )
}

export default AuthPage
