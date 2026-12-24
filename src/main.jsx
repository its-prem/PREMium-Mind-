import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { initSiteTheme } from './lib/siteTheme'
import './styles/site-dark.css' // night mode (generated)
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import './styles/unify.css' // one look for every page: buttons, cards, icons
import { installClickSound, installHoverNotes } from './lib/uiSounds'
import MaintenanceGate from './components/MaintenanceGate.jsx'
import { useSiteConfig } from './lib/siteConfig'
import { installAppSigning } from './lib/appSign'
import { installCopyGuard } from './lib/copyGuard'
import './styles/no-copy.css' // the text of the website cannot be selected / copied
import AppLanding from './components/AppLanding.jsx'
import Seo from './components/Seo.jsx'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { installErrorReport } from './lib/errorReport'

// Every other page is a separate download that starts only when the page is opened,
// so the home page loads fast. (The home page itself stays in the main file.)
const NotFound = lazy(() => import('./pages/NotFound.jsx'))
const Lecture = lazy(() => import('./pages/Lecture.jsx'))
const Watch = lazy(() => import('./pages/Watch.jsx'))
const Terms = lazy(() => import('./pages/Terms.jsx'))
const AppDownload = lazy(() => import('./pages/AppDownload.jsx'))
const ResumeEditor = lazy(() => import('./pages/ResumeEditor.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const Tools = lazy(() => import('./pages/Tools.jsx'))
const Calculator = lazy(() => import('./pages/Calculator.jsx'))
const Help = lazy(() => import('./pages/Help.jsx'))
const VideoPlayer = lazy(() => import('./pages/VideoPlayer.jsx'))
const VideoCourse = lazy(() => import('./pages/VideoCourse.jsx'))
const ErrorPage = lazy(() => import('./pages/ErrorPage.jsx'))
const MockTests = lazy(() => import('./pages/MockTests.jsx'))
const Syllabus = lazy(() => import('./pages/Syllabus.jsx'))
import SiteSwitch from './components/SiteSwitch.jsx'
const Notices = lazy(() => import('./pages/Notices.jsx'))
const AdmitCard = lazy(() => import('./pages/AdmitCard.jsx'))
const EkalyanStatus = lazy(() => import('./pages/EkalyanStatus.jsx'))
const EkalyanDashboard = lazy(() => import('./pages/EkalyanDashboard.jsx'))
const PaymentReturn = lazy(() => import('./pages/PaymentReturn.jsx'))
// Login pulls in the Firebase SDK, so it is loaded only when /login is opened.
const Login = lazy(() => import('./pages/Login.jsx'))
// Important Questions: the text reader and the micro format (A4 boxes) page
const QaReader = lazy(() => import('./pages/QaReader.jsx'))
const MicroSheetPage = lazy(() => import('./pages/MicroSheetPage.jsx'))
const MyStore = lazy(() => import('./pages/MyStore.jsx'))
// The admin panel (src/admin) is its own download, opened only at /admin
const Admin = lazy(() => import('./admin/Admin.jsx'))

// The ant and the butterfly are decoration: they download after the page has finished loading.
const Butterfly = lazy(() => import('./components/Butterfly.jsx'))
const Ant = lazy(() => import('./components/Ant.jsx'))

function Pets() {
  const { pathname } = useLocation()
  const site = useSiteConfig()
  const [on, setOn] = useState(false)
  useEffect(() => {
    const start = () => setOn(true)
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(start, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(start, 2500)
    return () => clearTimeout(id)
  }, [])
  // no pets in the admin panel and on the reading pages (PDF reader, micro format, questions reader)
  const quiet = ['/admin', '/watch', '/microsheet', '/qa'].some((p) => pathname.startsWith(p))
  if (!on || quiet) return null
  return (
    <Suspense fallback={null}>
      {site.butterfly && <Butterfly />}
      {site.ant && <Ant />}
    </Suspense>
  )
}

installCopyGuard() // no copying of the text (typing fields and the admin panel are free)
installAppSigning() // the Android app signs its requests to our server (app-only products)
installErrorReport() // tells the admin when something breaks (after the signing, so it sees every request)
initSiteTheme() // night mode: set before the first paint
installClickSound()
// the web app (Install from Chrome): the service worker only in the real site, never while developing
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
installHoverNotes()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      {/* Shows a maintenance page on every route while public/maintenance.json has "enabled": true */}
      <MaintenanceGate>
        <Seo />
        <Pets />
        {/* the first screen of the Android app (shown once) */}
        <AppLanding />
        <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/lecture" element={<Lecture />} />
            <Route path="/watch" element={<Watch />} />
            <Route path="/watch/:id" element={<Watch />} />
            <Route path="/termcondition" element={<Terms />} />
            <Route path="/app-download" element={<AppDownload />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/tools/:tool?" element={<Tools />} />
            <Route path="/calculator" element={<Calculator />} />
            <Route path="/help" element={<Help />} />
            <Route path="/video" element={<VideoPlayer />} />
            <Route path="/course/:id" element={<VideoCourse />} />
            <Route path="/403" element={<ErrorPage code={403} />} />
            <Route path="/500" element={<ErrorPage code={500} />} />
            <Route path="/mock-tests" element={<MockTests />} />
            <Route path="/payment-return" element={<PaymentReturn />} />
            <Route path="/notices" element={<SiteSwitch flag="noticeBoard"><Notices /></SiteSwitch>} />
            <Route path="/ekalyan" element={<EkalyanStatus />} />
            <Route path="/ekalyan/dashboard" element={<SiteSwitch flag="ekalyan"><EkalyanDashboard /></SiteSwitch>} />
            <Route path="/admit-card" element={<SiteSwitch flag="admitCard"><AdmitCard /></SiteSwitch>} />
            <Route path="/syllabus" element={<Syllabus />} />
            <Route path="/syllabus/:branch" element={<Syllabus />} />
            <Route path="/syllabus/:branch/:subject" element={<Syllabus />} />
            <Route path="/resume-editor/:productId" element={<ResumeEditor />} />
            <Route path="/login" element={<Login />} />
            <Route path="/qa/:id" element={<QaReader />} />
            <Route path="/microsheet/:id" element={<MicroSheetPage />} />
            <Route path="/my-store" element={<MyStore />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/:tab" element={<Admin />} />
            {/* addresses of the old HTML website (the query of a payment return is kept) */}
            <Route path="/index.html" element={<App />} />
            {/* a shared product card */}
            <Route path="/p/:id" element={<App />} />
            <Route path="/login.html" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </MaintenanceGate>
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
