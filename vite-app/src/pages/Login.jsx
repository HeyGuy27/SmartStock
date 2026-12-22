import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Package, Sparkles, TrendingUp, AlertTriangle, Clock, ArrowLeft } from 'lucide-react';
import warehouseIllustration from '../assets/login/warehouse-illustration.jpg';
import dashboardPreview from '../assets/login/dashboard-preview.png';

// Right-side scenes rotate with a crossfade every 5s (approved mockups v15/v16).
// REPLACEABLE BY DESIGN: to swap the imagery, edit this array only — each scene is
// either a built-in floating-card composition ('cards', labels come from locales)
// or a plain image ('image', framed like a product shot, never cropped).
const SCENES = [
  { type: 'cards', variant: 'sales' },
  { type: 'cards', variant: 'forecast' },
  { type: 'image', src: dashboardPreview },
  { type: 'image', src: warehouseIllustration },
];
const ROTATE_MS = 5000;

const SceneCards = ({ variant, t }) => (
  <div className="login-stage absolute inset-0" aria-hidden="true">
    <div className="login-float absolute inset-0">
      <div className="login-plane absolute start-[16%] top-[12%] w-[480px] max-w-[72%] bg-white dark:bg-[#232633] rounded-2xl p-5 shadow-[28px_38px_60px_rgba(45,50,100,0.22)] dark:shadow-[28px_38px_60px_rgba(0,0,0,0.55)]">
        <p className="ss-eyebrow">{variant === 'sales' ? t('sceneSales') : t('sceneForecast')}</p>
        <div className="flex items-center gap-2 mt-1.5">
          <TrendingUp className="w-5 h-5 text-[#4f5bff]" />
          <span className="text-[15px] font-semibold text-[#232633] dark:text-slate-100">{t('tagline')}</span>
        </div>
        <svg viewBox="0 0 440 130" className="w-full mt-3" dir="ltr">
          <defs>
            <linearGradient id={`loginGrad-${variant}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8f96e8" stopOpacity="0.55" />
              <stop offset="1" stopColor="#8f96e8" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path d="M0,104 C70,90 110,58 180,66 C250,74 290,38 360,30 L440,14 L440,130 L0,130 Z" fill={`url(#loginGrad-${variant})`} />
          <path d="M0,104 C70,90 110,58 180,66 C250,74 290,38 360,30 L440,14" fill="none" stroke="#4f5bff" strokeWidth="3" />
        </svg>
      </div>
      <div className="login-plane absolute start-[6%] top-[52%] w-[350px] max-w-[60%] bg-white dark:bg-[#232633] rounded-2xl p-5 shadow-[28px_38px_60px_rgba(45,50,100,0.20)] dark:shadow-[28px_38px_60px_rgba(0,0,0,0.55)]">
        <p className="ss-eyebrow">{t('sceneAttention')}</p>
        <div className="flex items-center gap-2 mt-2 text-sm text-[#555a75] dark:text-slate-300 dark:text-slate-300">
          <AlertTriangle className="w-4 h-4 text-[#b54708] shrink-0" />
          <span>{t('taglineSub')}</span>
        </div>
      </div>
      <div className="login-plane absolute end-[8%] top-[58%] bg-white dark:bg-[#232633] rounded-[10px] px-4 py-3 shadow-[16px_22px_36px_rgba(45,50,100,0.20)] dark:shadow-[16px_22px_36px_rgba(0,0,0,0.55)] flex items-center gap-2 text-[13px] font-semibold text-[#232633] dark:text-slate-100">
        <Sparkles className="w-4 h-4 text-[#4f5bff]" />
        {t('sceneAtlas')}
      </div>
    </div>
  </div>
);

const Login = ({ onLogin, language = 'en', setLanguage, onBack }) => {
  const { t } = useTranslation('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [rotationPaused, setRotationPaused] = useState(false);
  const reducedMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (rotationPaused || reducedMotion.current) return undefined;
    const id = setInterval(() => {
      setSceneIndex((i) => (i + 1) % SCENES.length);
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, [rotationPaused]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(err.message || t('loginFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full flex font-sans bg-[#ECEEF5] dark:bg-[#14161f] text-[#232633] dark:text-slate-100">
      {/* Start side: calm form (mirrors automatically in RTL) */}
      <div className="w-full lg:w-[46%] flex flex-col px-8 sm:px-14 py-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="w-[30px] h-[30px] rounded-full grid place-items-center shrink-0"
              style={{ background: 'conic-gradient(from 210deg, #4f5bff, #b9bdf5, #4f5bff)' }}
            >
              <Package className="text-white w-4 h-4" />
            </div>
            <span className="text-[13px] font-bold tracking-[0.2em] uppercase">{t('brand')}</span>
          </div>
          <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-[#8b90b3] hover:text-[#555a75] dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:-scale-x-100" />
              {t('backHome')}
            </button>
          )}
          <div className="flex items-center bg-white/70 dark:bg-white/10 rounded-full p-0.5" role="group" aria-label={t('languageLabel')}>
            <button
              type="button"
              onClick={() => setLanguage?.('en')}
              aria-pressed={language === 'en'}
              className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'en' ? 'bg-white dark:bg-slate-700 text-[#232633] dark:text-white shadow-sm' : 'text-[#8b90b3] hover:text-[#555a75] dark:hover:text-slate-200'}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage?.('he')}
              aria-pressed={language === 'he'}
              className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'he' ? 'bg-white dark:bg-slate-700 text-[#232633] dark:text-white shadow-sm' : 'text-[#8b90b3] hover:text-[#555a75] dark:hover:text-slate-200'}`}
            >
              עב
            </button>
          </div>
          </div>
        </div>

        <div className="w-full max-w-[400px] my-auto py-12">
          <h1 className="text-[34px] leading-tight font-semibold tracking-tight">{t('welcomeBack')}</h1>
          <p className="text-[#6f7494] dark:text-slate-400 text-[15px] leading-relaxed mt-2.5 mb-8">{t('welcomeSub')}</p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="login-email" className="block text-[13px] font-medium text-[#3d4152] dark:text-slate-300 mb-1.5">
              {t('emailPlaceholder')}
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
              required
              className="ss-input h-[46px] px-3.5"
            />

            <label htmlFor="login-password" className="block text-[13px] font-medium text-[#3d4152] dark:text-slate-300 mt-[18px] mb-1.5">
              {t('passwordPlaceholder')}
            </label>
            <div className="flex border border-[#d9dcef] dark:border-slate-700 rounded-[9px] overflow-hidden bg-white dark:bg-slate-900 focus-within:border-[#232633] dark:focus-within:border-slate-400 transition-colors">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('passwordPlaceholder')}
                required
                className="flex-1 h-[46px] px-3.5 text-sm bg-transparent focus:outline-none placeholder:text-[#8b90b3] dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                title={showPassword ? t('hidePassword') : t('showPassword')}
                aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                className="w-[50px] border-s border-[#e6e8f4] dark:border-slate-700 bg-[#f5f6fa] dark:bg-slate-800 text-[#6f7494] dark:text-slate-400 hover:text-[#232633] dark:hover:text-white grid place-items-center transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
              </button>
            </div>

            <div className="flex items-center justify-between pt-3.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#c3c9e2] accent-[#4f5bff] cursor-pointer"
                />
                <span className="text-sm text-[#555a75]">{t('rememberMe')}</span>
              </label>
              <a href="#" className="text-[12.5px] text-[#6f7494] dark:text-slate-400 hover:text-[#232633] dark:hover:text-white hover:underline">
                {t('forgotPassword')}
              </a>
            </div>

            {error && (
              <p className="text-[#c62f2f] dark:text-red-300 bg-[#fdecec] dark:bg-red-900/30 border border-[#f5c6c6] dark:border-red-800/50 rounded-[9px] px-4 py-2.5 text-sm mt-4" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="ss-btn-primary mt-8 px-9 h-12 text-[15px] shadow-[0_10px_24px_rgba(79,91,255,0.28)]"
            >
              {isSubmitting ? t('signingIn') : t('loginButton')}
            </button>
            <p className="text-[12.5px] text-[#8b90b3] mt-4" dir="ltr">
              {t('demoHint')}
            </p>
            <p className="flex items-start gap-1.5 text-[12.5px] text-[#8b90b3] dark:text-slate-400 mt-2">
              <Clock className="w-3.5 h-3.5 mt-px shrink-0" />
              <span>{t('wakeNote')}</span>
            </p>
          </form>
        </div>

        <p className="text-[12.5px] text-[#8b90b3]">{t('footNote')}</p>
      </div>

      {/* End side: rotating floating scenes (replaceable via SCENES above).
          Pause-friendly: rotation stops on hover/focus and for reduced-motion users. */}
      <div
        className="hidden lg:block flex-1 relative overflow-hidden bg-gradient-to-br from-[#dfe3f2] to-[#c9d0ec] dark:from-[#1b1e2e] dark:to-[#232847]"
        onMouseEnter={() => setRotationPaused(true)}
        onMouseLeave={() => setRotationPaused(false)}
        onFocus={() => setRotationPaused(true)}
        onBlur={() => setRotationPaused(false)}
      >
        <div className="absolute -top-44 -end-28 w-[640px] h-[640px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.75),transparent_65%)] dark:bg-[radial-gradient(circle,rgba(79,91,255,0.35),transparent_65%)] pointer-events-none" />
        {SCENES.map((scene, i) => (
          <div
            key={i}
            className={`absolute inset-0 transition-opacity duration-1000 ${i === sceneIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            aria-hidden={i !== sceneIndex}
          >
            {scene.type === 'cards' ? (
              <SceneCards variant={scene.variant} t={t} />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center p-14 pb-44">
                <img
                  src={scene.src}
                  alt=""
                  className="max-w-full max-h-full object-contain rounded-2xl shadow-[28px_38px_60px_rgba(45,50,100,0.22)]"
                />
              </div>
            )}
          </div>
        ))}

        <div className="absolute bottom-0 start-0 end-0 p-11 flex items-end justify-between gap-6">
          <div>
            <p className="text-[17px] font-semibold text-[#2c3050] dark:text-slate-100 leading-snug">{t('sceneTagline')}</p>
            <p className="text-[13px] text-[#6f7494] dark:text-slate-400 mt-1.5">{t('taglineSub')}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {SCENES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSceneIndex(i)}
                aria-label={`Slide ${i + 1}`}
                aria-current={i === sceneIndex}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${i === sceneIndex ? 'w-8 bg-[#4f5bff]' : 'w-1.5 bg-white/70 hover:bg-white'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
