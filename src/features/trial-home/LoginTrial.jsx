import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Check, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../main.jsx';
import { useLanguage } from '../../LanguageContext.jsx';
import { ASSET } from './useCampaign.js';
import './login.css';

const TEXT = {
  brand: ['NCL History Archive', 'NCL 歷史檔案庫'],
  tagline: ['DSE History resources, practice and progress in one place.', 'DSE 歷史資源、練習與進度，盡在一處。'],
  google: ['Continue with Google', '使用 Google 帳戶繼續'],
  school: ['Use your school Google account.', '請使用學校的 Google 帳戶。'],
  signedInAs: ['Signed in as {email}', '已登入：{email}'],
  continue: ['Continue', '繼續'],
  step1: ['Checking your account', '正在核對帳戶'],
  step2: ['Loading your role and classes', '正在載入身分及班別'],
  step3: ['Preparing your interface', '正在準備介面'],
  teacher: ['Opening the teacher workspace…', '正在開啟教師工作區…'],
  student: ['Entering the conference room…', '正在進入作戰會議室…'],
  preview: ['Trial preview — route as', '試行預覽 — 以此身分進入'],
  auto: ['Account role', '帳戶身分'],
  asStudent: ['Student', '學生'],
  asAdmin: ['Teacher', '教師'],
  placeholder: ['Trial placeholder: this page does not replace the real sign-in yet.', '試行版：此頁暫未取代正式登入頁面。'],
  failed: ['Sign-in did not complete. Please try again.', '登入未完成，請再試一次。']
};

const STEP_MS = 650;

export default function LoginTrial() {
  const { user: realUser, loginWithGoogle } = useAuth();
  const { language } = useLanguage();
  const t = (key, vars = {}) => TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const navigate = useNavigate();
  const [stage, setStage] = useState('start');
  const [step, setStep] = useState(0);
  const [route, setRoute] = useState('auto');
  const [error, setError] = useState('');
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(id => window.clearTimeout(id)), []);

  const later = (fn, ms) => timers.current.push(window.setTimeout(fn, ms));

  const destination = () => {
    if (route === 'student') return 'student';
    if (route === 'admin') return 'admin';
    return realUser?.isAdmin ? 'admin' : 'student';
  };

  const proceed = () => {
    setStage('loading');
    setStep(0);
    [1, 2, 3].forEach(n => later(() => setStep(n), STEP_MS * n));
    later(() => {
      const target = destination();
      setStage(target === 'admin' ? 'admin' : 'enter');
      later(() => (target === 'admin' ? navigate('/') : navigate('/trial-home', { state: { intro: true } })), target === 'admin' ? 900 : 2450);
    }, STEP_MS * 3 + 300);
  };

  const signIn = async () => {
    setError('');
    if (realUser) {
      proceed();
      return;
    }
    try {
      await loginWithGoogle();
      proceed();
    } catch {
      setError(t('failed'));
    }
  };

  const steps = [t('step1'), t('step2'), t('step3')];

  return (
    <div className="lg-root">
      <div className="lg-bg" style={{ backgroundImage: `url(${ASSET}login-desk.webp)` }} aria-hidden="true" />

      <AnimatePresence mode="wait">
        {(stage === 'start' || stage === 'loading' || stage === 'admin') && (
          <Motion.main
            key="card"
            className="lg-card"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
          >
            <img src="/icons/icon-192.png" alt="" className="lg-logo" />
            <h1>{t('brand')}</h1>
            <p className="lg-tagline">{t('tagline')}</p>

            {stage === 'start' && (
              <>
                {realUser ? (
                  <>
                    <p className="lg-signed">{t('signedInAs', { email: realUser.email })}</p>
                    <button type="button" className="lg-google" onClick={signIn}>
                      <ShieldCheck size={18} /> {t('continue')}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="lg-google" onClick={signIn}>
                      <span className="lg-g" aria-hidden="true">G</span> {t('google')}
                    </button>
                    <p className="lg-hint">{t('school')}</p>
                  </>
                )}
                {error && <p className="lg-error" role="alert">{error}</p>}

                <fieldset className="lg-route">
                  <legend>{t('preview')}</legend>
                  {[['auto', t('auto')], ['student', t('asStudent')], ['admin', t('asAdmin')]].map(([id, label]) => (
                    <label key={id} className={route === id ? 'is-on' : ''}>
                      <input type="radio" name="route" checked={route === id} onChange={() => setRoute(id)} />
                      {label}
                    </label>
                  ))}
                </fieldset>
              </>
            )}

            {(stage === 'loading' || stage === 'admin') && (
              <div className="lg-progress" role="status" aria-live="polite">
                <div className="lg-bar"><span style={{ width: `${stage === 'admin' ? 100 : (step / 3) * 100}%` }} /></div>
                <ol>
                  {steps.map((label, index) => (
                    <li key={label} className={step > index || stage === 'admin' ? 'is-done' : step === index ? 'is-active' : ''}>
                      {step > index || stage === 'admin' ? <Check size={14} /> : step === index ? <Loader2 size={14} className="lg-spin" /> : <span className="lg-dot" />}
                      {label}
                    </li>
                  ))}
                </ol>
                {stage === 'admin' && <p className="lg-next"><LogIn size={14} /> {t('teacher')}</p>}
              </div>
            )}

            <p className="lg-placeholder">{t('placeholder')}</p>
          </Motion.main>
        )}

        {stage === 'enter' && (
          <Motion.div key="enter" className="lg-enter" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="lg-room" style={{ backgroundImage: `url(${ASSET}war-room-tall.webp)` }} />
            <Motion.div className="lg-door lg-door--left" initial={{ x: 0 }} animate={{ x: '-100%' }} transition={{ delay: 0.5, duration: 1.2, ease: [0.7, 0, 0.3, 1] }} />
            <Motion.div className="lg-door lg-door--right" initial={{ x: 0 }} animate={{ x: '100%' }} transition={{ delay: 0.5, duration: 1.2, ease: [0.7, 0, 0.3, 1] }} />
            <Motion.p className="lg-enter-text" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 0.6, duration: 0.5 }}>
              {t('student')}
            </Motion.p>
            <div className="lg-veil" aria-hidden="true" />
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
