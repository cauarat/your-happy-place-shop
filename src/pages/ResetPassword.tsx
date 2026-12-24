import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

// Supabase's default minimum. A shorter password is refused by the server
// anyway; checking here just says so before the round trip.
const MIN_LENGTH = 6;

/**
 * Where the "forgot password" email lands.
 *
 * Opening the link signs the person in with a one-off recovery session, and
 * this page spends it on choosing a new password. Without it the link only
 * signed them in, and they never got to set anything.
 */
const ResetPassword = () => {
  const { session, loading, endRecovery } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = password.length > 0 && confirm.length > 0 && !saving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (password.length < MIN_LENGTH) return setError(t('reset_too_short'));
    if (password !== confirm) return setError(t('reset_mismatch'));

    setSaving(true);
    setError('');
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message || t('login_error_generic'));
      return;
    }
    endRecovery();
    toast.success(t('reset_success'));
    navigate('/', { replace: true });
  };

  const inputClass =
    'flex-1 min-w-0 h-[52px] bg-transparent outline-none text-[16px] text-zinc-900 placeholder:text-zinc-400 placeholder:font-light caret-black';

  return (
    <div className="flex flex-col w-full min-h-screen bg-[#FDFDFD] text-black">
      <div className="flex flex-col items-center justify-center flex-1 w-full max-w-md mx-auto px-6 py-12">
        <div className="mb-6 w-[80px] h-[80px] rounded-[22px] overflow-hidden bg-white border border-black/5 shadow-[0_8px_32px_rgba(0,0,0,0.08)]">
          <img src="/apple-touch-icon.png" alt="Villaoro" className="w-full h-full object-cover" />
        </div>

        <h1 className="text-[24px] font-semibold text-zinc-900 tracking-tight text-center mb-2.5">
          {t('reset_title')}
        </h1>

        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-zinc-400 mt-6" />
        ) : !session ? (
          // The link was used already, has expired, or this page was opened
          // directly. There is no account to change the password of.
          <>
            <p className="text-[15px] text-zinc-500 text-center leading-relaxed mb-8 max-w-[320px]">
              {t('reset_expired')}
            </p>
            <Link
              to="/login"
              className="w-full h-[56px] flex items-center justify-center rounded-[20px] bg-zinc-900 text-white text-[16px] font-medium"
            >
              {t('reset_back_to_login')}
            </Link>
          </>
        ) : (
          <>
            <p className="text-[15px] text-zinc-500 text-center leading-relaxed mb-8 max-w-[320px]">
              {t('reset_subtitle')}
            </p>
            <form onSubmit={handleSubmit} className="w-full flex flex-col">
              <div className="w-full bg-white rounded-3xl px-5 shadow-[0_2px_20px_rgba(0,0,0,0.04)] border border-zinc-100">
                <label className="flex items-center gap-3 py-1">
                  <Lock className="w-[18px] h-[18px] text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span className="sr-only">{t('reset_new_password')}</span>
                  <input
                    id="reset-password"
                    type={show ? 'text' : 'password'}
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    placeholder={t('reset_new_password')}
                    autoComplete="new-password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    className="shrink-0 p-2 -mr-2 rounded-full text-zinc-400 hover:text-zinc-700 transition-colors"
                    aria-label={show ? t('login_hide_password') : t('login_show_password')}
                  >
                    {show ? <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.75} /> : <Eye className="w-[18px] h-[18px]" strokeWidth={1.75} />}
                  </button>
                </label>
                <div className="h-px bg-gradient-to-r from-transparent via-zinc-100 to-transparent" />
                <label className="flex items-center gap-3 py-1">
                  <Lock className="w-[18px] h-[18px] text-zinc-400 shrink-0" strokeWidth={1.75} />
                  <span className="sr-only">{t('reset_confirm_password')}</span>
                  <input
                    id="reset-password-confirm"
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    onChange={(e) => {
                      setConfirm(e.target.value);
                      setError('');
                    }}
                    placeholder={t('reset_confirm_password')}
                    autoComplete="new-password"
                    className={inputClass}
                  />
                </label>
              </div>

              {error && (
                <p className="text-[13px] text-red-500 text-center mt-3 px-2 leading-relaxed" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className={`mt-6 w-full h-[56px] flex items-center justify-center rounded-[20px] font-medium tracking-wide text-[16px] transition-colors ${
                  canSubmit ? 'bg-zinc-900 text-white hover:bg-black' : 'bg-zinc-100 text-zinc-400 cursor-not-allowed'
                }`}
              >
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : t('reset_cta')}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
