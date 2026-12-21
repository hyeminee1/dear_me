import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'

import AppLayout from '../components/AppLayout.jsx'
import ProtectedRoute from '../components/ProtectedRoute.jsx'

import AuthPage from '../features/auth/AuthPage.jsx'
import CapsuleComposer from '../features/capsules/CapsuleComposer.jsx'
import CapsuleDetailPage from '../features/capsules/CapsuleDetailPage.jsx'
import CapsuleListPage from '../features/capsules/CapsuleListPage.jsx'
import MemoryArchivePage from '../features/memories/MemoryArchivePage.jsx'
import QuestionsPage from '../features/questions/QuestionsPage.jsx'

import HomePage from '../pages/HomePage.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import PlaceholderPage from '../pages/PlaceholderPage.jsx'

const authPages = [
  { path: 'login', title: '로그인' },
  { path: 'signup', title: '회원가입' },
  { path: 'reset-password', title: '비밀번호 재설정' },
]

const protectedPages = [
  {
    path: 'capsules',
    title: '나의 타임캡슐',
    description: '내가 만든 타임캡슐을 모아볼 수 있습니다.',
  },
  {
    path: 'capsules/:capsuleId',
    title: '타임캡슐 상세',
    description: '타임캡슐의 내용을 확인합니다.',
  },
  {
    path: 'memories',
    title: '추억 보관함',
    description: '소중한 추억을 돌아보는 공간입니다.',
  },
  {
    path: 'questions',
    title: '미래의 나에게 질문하기',
    description: '미래의 나에게 질문을 남겨보세요.',
  },
  {
    path: 'mypage',
    title: '마이페이지',
    description: '나의 서비스 이용 정보를 관리합니다.',
  },
  {
    path: 'settings/notifications',
    title: '알림 설정',
    description: '타임캡슐 알림을 관리합니다.',
  },
]

const pages = [
  ...authPages,
  {
    path: 'capsules/new',
    title: '타임캡슐 만들기',
  },
  ...protectedPages,
]

function DocumentTitle() {
  const { pathname } = useLocation()

  const currentPage = pages.find((page) => {
    const routeSegments = page.path.split('/')
    const pathSegments = pathname.split('/').filter(Boolean)

    return routeSegments.length === pathSegments.length
      && routeSegments.every(
        (segment, index) =>
          segment.startsWith(':') || segment === pathSegments[index],
      )
  })

  useEffect(() => {
    document.title = currentPage
      ? `${currentPage.title} | Dear Future Me`
      : 'Dear Future Me — 미래의 나에게 보내는 타임캡슐'
  }, [currentPage])

  return null
}

function AppRoutes() {
  return (
    <>
      <DocumentTitle />

      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />

          {authPages.map((page) => (
            <Route
              key={page.path}
              path={page.path}
              element={<AuthPage />}
            />
          ))}

          {/* 로그인 없이 편지 작성 가능 */}
          <Route
            path="capsules/new"
            element={<CapsuleComposer />}
          />

          {/* 로그인 후 이용 가능한 페이지 */}
          <Route element={<ProtectedRoute />}>
            {protectedPages.map((page) => (
              <Route
                key={page.path}
                path={page.path}
                element={
                  page.path === 'capsules'
                    ? <CapsuleListPage />
                    : page.path === 'capsules/:capsuleId'
                      ? <CapsuleDetailPage />
                      : page.path === 'memories'
                        ? <MemoryArchivePage />
                        : page.path === 'questions'
                          ? <QuestionsPage />
                          : (
                            <PlaceholderPage
                              title={page.title}
                              description={page.description}
                            />
                          )
                }
              />
            ))}
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default AppRoutes
