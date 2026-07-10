import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, Lock, UserCircle } from 'lucide-react';

const Login = ({ onLogin }) => {
  const { t } = useTranslation('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#4684cd] relative overflow-hidden font-sans">

      {/* Visual Effects: Ambient Glow Background */}
      <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-black/10 backdrop-blur-3xl"></div>
      <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[70%] bg-sky-300/30 rounded-full blur-[120px]"></div>
      <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[70%] bg-blue-900/40 rounded-full blur-[120px]"></div>

      <div className="relative z-10 w-full max-w-sm px-4 flex flex-col items-center">

        {/* Logo and Identity */}
        <div className="flex flex-col items-center mb-16">
          <div className="w-[100px] h-[100px] bg-[#0A3D73] rounded-full flex items-center justify-center mb-6 shadow-sm border border-white/10">
            <UserCircle className="w-[70px] h-[70px] text-white opacity-95" strokeWidth={1.2} />
          </div>
          <h1 className="text-white text-[1.4rem] font-light tracking-[0.2em] uppercase">
            {t('title')}
          </h1>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="w-full space-y-7">

          {/* Email field */}
          <div className="relative flex items-center border-b border-white hover:border-white/80 transition-colors pb-3">
            <Mail className="absolute left-1 text-white w-[22px] h-[22px] opacity-90" strokeWidth={1.5} />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
              className="w-full bg-transparent border-none outline-none text-white placeholder-white/70 pl-[52px] pr-4 text-[17px] font-light py-1 focus:ring-0"
            />
          </div>

          {/* Password field */}
          <div className="relative flex items-center border-b border-white hover:border-white/80 transition-colors pb-3">
            <Lock className="absolute left-1 text-white w-[22px] h-[22px] opacity-90" strokeWidth={1.5} />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('passwordPlaceholder')}
              className="w-full bg-transparent border-none outline-none text-white placeholder-white/70 pl-[52px] pr-4 text-[17px] font-light py-1 focus:ring-0"
            />
          </div>

          {/* Extra Options */}
          <div className="flex items-center justify-between text-white my-8 pt-1">
            <label className="flex items-center space-x-3 cursor-pointer group">
              <div className="relative flex items-center justify-center w-[16px] h-[16px] rounded-sm bg-[#0A3D73] border border-white/20 shadow-sm">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="absolute opacity-0 w-full h-full cursor-pointer z-10"
                />
                {rememberMe && (
                  <svg className="w-3 h-3 text-white pointer-events-none" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M12.207 4.793a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0l-2-2a1 1 0 011.414-1.414L6.5 9.086l4.293-4.293a1 1 0 011.414 0z" />
                  </svg>
                )}
              </div>
              <span className="text-[14px] font-light tracking-wide opacity-95 ml-2">{t('rememberMe')}</span>
            </label>
            <a href="#" className="text-[14px] italic hover:underline font-light tracking-wide opacity-90 transition-opacity">
              {t('forgotPassword')}
            </a>
          </div>

          {/* Error message */}
          {error && (
            <p className="text-red-100 bg-red-900/30 border border-red-200/30 rounded-lg px-4 py-2 text-sm text-center -mt-2">
              {error}
            </p>
          )}

          {/* Submit Button */}
          <div className="pt-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#0A3D73] hover:bg-[#07305c] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-[15px] py-[16px] tracking-[0.2em] transition-all duration-300 transform hover:-translate-y-0.5 active:translate-y-0 shadow-lg"
            >
              {isSubmitting ? t('signingIn') : t('loginButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;