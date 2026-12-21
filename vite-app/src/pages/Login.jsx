import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, Lock, Eye, EyeOff, Package } from 'lucide-react';
import warehouseIllustration from '../assets/login/warehouse-illustration.jpg';
import warehouseScan from '../assets/login/warehouse-scan.jpg';
import dashboardPreview from '../assets/login/dashboard-preview.png';

// Order matters for the first-impression frame — our own product first, then the warehouse shots.
// The dashboard is a UI screenshot, so it's shown fully framed (never cropped) like a product
// mockup; the warehouse photos are real photography, so they go full-bleed instead.
const SLIDES = [
  { src: dashboardPreview, type: 'screenshot' },
  { src: warehouseIllustration, type: 'photo' },
  { src: warehouseScan, type: 'photo' },
];
const ROTATE_MS = 5000;

const Login = ({ onLogin, language = 'en', setLanguage }) => {
  const { t } = useTranslation('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setSlideIndex((i) => (i + 1) % SLIDES.length);
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, []);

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
    <div className="min-h-dvh w-full flex font-sans bg-white">
      {/* Left: form */}
      <div className="w-full lg:w-[45%] flex flex-col justify-center px-8 sm:px-16 py-12">
        <div className="w-full max-w-sm mx-auto">
          <div className="flex items-center justify-end mb-6">
            <div className="flex items-center bg-slate-100 rounded-full p-0.5" role="group" aria-label={t('languageLabel')}>
              <button
                type="button"
                onClick={() => setLanguage?.('en')}
                aria-pressed={language === 'en'}
                className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'en' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage?.('he')}
                aria-pressed={language === 'he'}
                className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'he' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                עב
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 mb-12">
            <div className="bg-orange-500 p-2 rounded-lg"><Package className="text-white w-6 h-6" /></div>
            <span className="text-2xl font-bold text-slate-800">{t('brand')}</span>
          </div>

          <h1 className="text-3xl font-bold text-slate-800 mb-2">{t('title')}</h1>
          <p className="text-slate-500 mb-8">{t('subtitle')}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Mail className="absolute start-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl ps-12 pe-4 py-3.5 text-slate-800 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 focus:border-[#1e3a8a]/40 transition-colors"
              />
            </div>

            <div className="relative">
              <Lock className="absolute start-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('passwordPlaceholder')}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl ps-12 pe-12 py-3.5 text-slate-800 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 focus:border-[#1e3a8a]/40 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                title={showPassword ? t('hidePassword') : t('showPassword')}
                className="absolute end-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3a8a] focus:ring-[#1e3a8a]/30 cursor-pointer"
                />
                <span className="text-sm text-slate-600">{t('rememberMe')}</span>
              </label>
              <a href="#" className="text-sm font-semibold text-[#1e3a8a] hover:underline">
                {t('forgotPassword')}
              </a>
            </div>

            {error && (
              <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-sm text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-sm py-3.5 rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              {isSubmitting ? t('signingIn') : t('loginButton')}
            </button>
          </form>
        </div>
      </div>

      {/* Right: rotating visual panel */}
      <div className="hidden lg:block lg:w-[55%] relative overflow-hidden bg-[#1e3a8a]">
        {/* Ambient decoration so the panel doesn't look bare behind the framed screenshot slide */}
        <div className="absolute top-[-15%] end-[-10%] w-[55%] h-[55%] bg-white/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-[10%] start-[-15%] w-[50%] h-[50%] bg-white/5 rounded-full blur-[100px]" />

        {SLIDES.map((slide, i) => (
          <div
            key={slide.src}
            className={`absolute inset-0 transition-opacity duration-1000 ${i === slideIndex ? 'opacity-100' : 'opacity-0'}`}
          >
            {slide.type === 'screenshot' ? (
              <div className="absolute inset-0 flex items-center justify-center p-12 pb-40">
                <img
                  src={slide.src}
                  alt=""
                  className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl ring-1 ring-white/10"
                />
              </div>
            ) : (
              <img src={slide.src} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A3D73]/90 via-[#1e3a8a]/5 to-transparent pointer-events-none" />

        <div className="absolute bottom-0 start-0 end-0 p-12 text-white">
          <h2 className="text-3xl font-bold mb-2">{t('tagline')}</h2>
          <p className="text-white/80 mb-6">{t('taglineSub')}</p>
          <div className="flex gap-2">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSlideIndex(i)}
                aria-label={`Slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${i === slideIndex ? 'w-8 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/60'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
