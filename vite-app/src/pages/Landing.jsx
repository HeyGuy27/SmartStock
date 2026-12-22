import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Package, Sparkles, TrendingUp, AlertTriangle, Moon, Sun, ArrowRight,
  ScanSearch, ClipboardList, FileSpreadsheet, Languages, Bot, Clock,
} from 'lucide-react';

const GITHUB_URL = 'https://github.com/HeyGuy27/SmartStock';

// Hero scenes rotate with a crossfade every 5s, same pattern as Login.jsx.
// REPLACEABLE BY DESIGN: to swap the imagery, edit this array only — each scene is
// a built-in floating-card composition whose labels come from the landing locales.
// Card content is qualitative on purpose: no invented sales/accuracy numbers.
const SCENES = [
  { variant: 'forecast' },
  { variant: 'attention' },
  { variant: 'orders' },
];
const ROTATE_MS = 5000;

const GithubMark = ({ className }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

const SceneCards = ({ variant, t }) => {
  const main = {
    forecast: { eyebrow: t('sceneForecast'), line: t('sceneForecastLine'), Icon: TrendingUp },
    attention: { eyebrow: t('sceneAttention'), line: t('sceneAttentionLine'), Icon: AlertTriangle },
    orders: { eyebrow: t('sceneOrders'), line: t('sceneOrdersLine'), Icon: ClipboardList },
  }[variant];
  const MainIcon = main.Icon;
  return (
    <div className="login-stage absolute inset-0" aria-hidden="true">
      <div className="login-float absolute inset-0">
        <div className="login-plane absolute start-[14%] top-[10%] w-[480px] max-w-[74%] bg-white dark:bg-[#232633] rounded-2xl p-5 shadow-[28px_38px_60px_rgba(45,50,100,0.22)] dark:shadow-[28px_38px_60px_rgba(0,0,0,0.55)]">
          <p className="ss-eyebrow">{main.eyebrow}</p>
          <div className="flex items-center gap-2 mt-1.5">
            <MainIcon className="w-5 h-5 text-[#4f5bff] shrink-0" />
            <span className="text-[15px] font-semibold text-[#232633] dark:text-slate-100">{main.line}</span>
          </div>
          <svg viewBox="0 0 440 130" className="w-full mt-3" dir="ltr">
            <defs>
              <linearGradient id={`landingGrad-${variant}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#8f96e8" stopOpacity="0.55" />
                <stop offset="1" stopColor="#8f96e8" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path d="M0,104 C70,90 110,58 180,66 C250,74 290,38 360,30 L440,14 L440,130 L0,130 Z" fill={`url(#landingGrad-${variant})`} />
            <path d="M0,104 C70,90 110,58 180,66 C250,74 290,38 360,30 L440,14" fill="none" stroke="#4f5bff" strokeWidth="3" />
          </svg>
        </div>
        <div className="login-plane absolute start-[4%] top-[54%] w-[350px] max-w-[62%] bg-white dark:bg-[#232633] rounded-2xl p-5 shadow-[28px_38px_60px_rgba(45,50,100,0.20)] dark:shadow-[28px_38px_60px_rgba(0,0,0,0.55)]">
          <p className="ss-eyebrow">{t('sceneAttention')}</p>
          <div className="flex items-center gap-2 mt-2 text-sm text-[#555a75] dark:text-slate-300">
            <ScanSearch className="w-4 h-4 text-[#b54708] shrink-0" />
            <span>{t('sceneShrinkage')}</span>
          </div>
        </div>
        <div className="login-plane absolute end-[6%] top-[60%] max-w-[70%] bg-white dark:bg-[#232633] rounded-[10px] px-4 py-3 shadow-[16px_22px_36px_rgba(45,50,100,0.20)] dark:shadow-[16px_22px_36px_rgba(0,0,0,0.55)] flex items-center gap-2 text-[13px] font-semibold text-[#232633] dark:text-slate-100">
          <Sparkles className="w-4 h-4 text-[#4f5bff] shrink-0" />
          {t('sceneAtlas')}
        </div>
      </div>
    </div>
  );
};

const Landing = ({ onOpenDemo, language = 'en', setLanguage, theme, setTheme }) => {
  const { t } = useTranslation('landing');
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

  const isDark = theme === 'dark'
    || (theme === 'system' && typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const features = [
    { Icon: TrendingUp, title: t('featureForecastTitle'), body: t('featureForecastBody') },
    { Icon: ScanSearch, title: t('featureShrinkageTitle'), body: t('featureShrinkageBody') },
    { Icon: Bot, title: t('featureAtlasTitle'), body: t('featureAtlasBody') },
    { Icon: ClipboardList, title: t('featureOrdersTitle'), body: t('featureOrdersBody') },
    { Icon: FileSpreadsheet, title: t('featureCsvTitle'), body: t('featureCsvBody') },
    { Icon: Languages, title: t('featureRtlTitle'), body: t('featureRtlBody') },
  ];

  return (
    <div className="h-dvh overflow-y-auto motion-safe:scroll-smooth w-full font-sans bg-[#ECEEF5] dark:bg-[#14161f] text-[#232633] dark:text-slate-100">
      {/* Nav */}
      <header className="max-w-7xl mx-auto flex items-center gap-4 sm:gap-8 px-5 sm:px-10 py-5">
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="w-[30px] h-[30px] rounded-full grid place-items-center shrink-0"
            style={{ background: 'conic-gradient(from 210deg, #4f5bff, #b9bdf5, #4f5bff)' }}
          >
            <Package className="text-white w-4 h-4" />
          </div>
          <span className="text-[13px] font-bold tracking-[0.2em] uppercase">{t('brand')}</span>
        </div>
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3d4266] dark:text-slate-300">
          <a href="#features" className="hover:text-[#232633] dark:hover:text-white transition-colors">{t('navFeatures')}</a>
          <a href="#atlas" className="hover:text-[#232633] dark:hover:text-white transition-colors">{t('navAtlas')}</a>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="hover:text-[#232633] dark:hover:text-white transition-colors">{t('navGithub')}</a>
        </nav>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setTheme?.(isDark ? 'light' : 'dark')}
          aria-label={t('themeLabel')}
          title={t('themeLabel')}
          className="w-9 h-9 grid place-items-center rounded-full bg-white/70 dark:bg-white/10 text-[#555a75] dark:text-slate-300 hover:text-[#232633] dark:hover:text-white transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
        </button>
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
        <button
          type="button"
          onClick={onOpenDemo}
          className="ss-btn-primary hidden sm:inline-flex items-center px-6 h-11 text-sm shadow-[0_10px_24px_rgba(79,91,255,0.28)]"
        >
          {t('openDemo')}
        </button>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute -top-52 end-[-10%] w-[760px] h-[760px] rounded-full bg-[radial-gradient(circle,rgba(185,189,245,0.55),transparent_65%)] dark:bg-[radial-gradient(circle,rgba(79,91,255,0.30),transparent_65%)] pointer-events-none" />
        <div className="relative max-w-7xl mx-auto grid lg:grid-cols-2 gap-6 lg:gap-4 px-5 sm:px-10 pt-10 sm:pt-16 lg:pt-20 pb-14 lg:pb-24 items-center">
          <div className="max-w-[620px]">
            <p className="ss-eyebrow !text-[#4f5bff] dark:!text-[#b9bdf5]">{t('eyebrow')}</p>
            <h1 className="text-[44px] sm:text-[64px] lg:text-[72px] font-[550] tracking-[-0.025em] leading-[1.04] mt-4">
              {t('headline')}
            </h1>
            <p className="text-[17px] sm:text-[19px] leading-relaxed text-[#3d4266] dark:text-slate-300 mt-6 max-w-[540px]">
              {t('sub')}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-9">
              <button
                type="button"
                onClick={onOpenDemo}
                className="ss-btn-primary inline-flex items-center gap-2 px-8 h-[52px] text-[15px] shadow-[0_10px_24px_rgba(79,91,255,0.28)]"
              >
                {t('openDemo')}
                <ArrowRight className="w-4 h-4 rtl:-scale-x-100" />
              </button>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="ss-btn-ghost inline-flex items-center gap-2 px-7 h-[52px] text-[15px]"
              >
                <GithubMark className="w-4.5 h-4.5" />
                {t('viewGithub')}
              </a>
            </div>
            <p className="flex items-start gap-1.5 text-[12.5px] text-[#8b90b3] dark:text-slate-400 mt-4 max-w-[480px]">
              <Clock className="w-3.5 h-3.5 mt-px shrink-0" />
              <span>{t('wakeNote')}</span>
            </p>
            <p className="text-[13px] text-[#5a608a] dark:text-slate-400 leading-relaxed mt-8 max-w-[520px]">
              {t('finePrint')}
            </p>
          </div>

          {/* Floating rotating product cards (replaceable via SCENES above).
              Pause-friendly: rotation stops on hover/focus and for reduced-motion users. */}
          <div
            className="relative h-[360px] sm:h-[440px] lg:h-[560px]"
            onMouseEnter={() => setRotationPaused(true)}
            onMouseLeave={() => setRotationPaused(false)}
            onFocus={() => setRotationPaused(true)}
            onBlur={() => setRotationPaused(false)}
          >
            <div className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-[#dfe3f2] to-[#c9d0ec] dark:from-[#1b1e2e] dark:to-[#232847] overflow-hidden">
              <div className="absolute -top-44 -end-28 w-[560px] h-[560px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.75),transparent_65%)] dark:bg-[radial-gradient(circle,rgba(79,91,255,0.35),transparent_65%)] pointer-events-none" />
              {SCENES.map((scene, i) => (
                <div
                  key={scene.variant}
                  className={`absolute inset-0 transition-opacity duration-1000 ${i === sceneIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                  aria-hidden={i !== sceneIndex}
                >
                  <SceneCards variant={scene.variant} t={t} />
                </div>
              ))}
              <div className="absolute bottom-5 start-0 end-0 flex justify-center gap-2">
                {SCENES.map((scene, i) => (
                  <button
                    key={scene.variant}
                    type="button"
                    onClick={() => setSceneIndex(i)}
                    aria-label={t('sceneSlide', { n: i + 1 })}
                    aria-current={i === sceneIndex}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${i === sceneIndex ? 'w-8 bg-[#4f5bff]' : 'w-1.5 bg-white/70 hover:bg-white dark:bg-white/30 dark:hover:bg-white/60'}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-5 sm:px-10 py-14 lg:py-20">
        <h2 className="text-[30px] sm:text-[38px] font-[550] tracking-[-0.02em] leading-tight">{t('featuresTitle')}</h2>
        <p className="text-[16px] text-[#555a75] dark:text-slate-400 leading-relaxed mt-3 max-w-[640px]">{t('featuresSub')}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-10">
          {features.map(({ Icon, title, body }) => (
            <article key={title} className="ss-card p-6">
              <div className="w-10 h-10 rounded-xl bg-[#eef0ff] dark:bg-[#4f5bff]/20 grid place-items-center">
                <Icon className="w-5 h-5 text-[#4f5bff] dark:text-[#b9bdf5]" />
              </div>
              <h3 className="text-[16px] font-semibold mt-4">{title}</h3>
              <p className="text-sm text-[#555a75] dark:text-slate-400 leading-relaxed mt-2">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Atlas band */}
      <section id="atlas" className="max-w-7xl mx-auto px-5 sm:px-10 pb-14 lg:pb-20">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#2c3050] to-[#4f5bff] dark:from-[#1b1e2e] dark:to-[#33365a] text-white p-8 sm:p-12 lg:p-16">
          <div className="absolute -top-40 -end-24 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle,rgba(185,189,245,0.45),transparent_65%)] pointer-events-none" />
          <div className="relative max-w-[680px]">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#b9bdf5] flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> {t('atlasEyebrow')}
            </p>
            <h2 className="text-[28px] sm:text-[36px] font-[550] tracking-[-0.02em] leading-tight mt-4">{t('atlasTitle')}</h2>
            <p className="text-[16px] leading-relaxed text-white/85 mt-4">{t('atlasBody')}</p>
            <p className="text-[13px] leading-relaxed text-white/65 mt-5">{t('atlasNote')}</p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-7xl mx-auto px-5 sm:px-10 pb-16 lg:pb-24 text-center">
        <h2 className="text-[28px] sm:text-[36px] font-[550] tracking-[-0.02em] leading-tight">{t('ctaTitle')}</h2>
        <p className="text-[16px] text-[#555a75] dark:text-slate-400 leading-relaxed mt-3 max-w-[560px] mx-auto">{t('ctaBody')}</p>
        <div className="flex flex-wrap justify-center items-center gap-3 mt-8">
          <button
            type="button"
            onClick={onOpenDemo}
            className="ss-btn-primary inline-flex items-center gap-2 px-8 h-[52px] text-[15px] shadow-[0_10px_24px_rgba(79,91,255,0.28)]"
          >
            {t('openDemo')}
            <ArrowRight className="w-4 h-4 rtl:-scale-x-100" />
          </button>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="ss-btn-ghost inline-flex items-center gap-2 px-7 h-[52px] text-[15px]"
          >
            <GithubMark className="w-4.5 h-4.5" />
            {t('viewGithub')}
          </a>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-[12.5px] text-[#8b90b3] dark:text-slate-400 mt-4">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{t('wakeNote')}</span>
        </p>
      </section>

      <footer className="border-t border-[#e4e6f2] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-5 sm:px-10 py-7 flex flex-wrap items-center gap-3 text-[13px] text-[#8b90b3] dark:text-slate-400">
          <span>{t('footerLine')}</span>
          <div className="flex-1" />
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:text-[#232633] dark:hover:text-white transition-colors">
            <GithubMark className="w-4 h-4" /> {t('navGithub')}
          </a>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
