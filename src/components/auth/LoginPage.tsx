import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { authApi } from '../../services/apiClient';
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Loader2,
  Eye,
  EyeOff,
  MailCheck,
  KeyRound,
  RefreshCw,
} from 'lucide-react';

type AuthViewMode = 'login' | 'verify_login_otp' | 'forgot_send' | 'forgot_verify' | 'forgot_reset';

export const LoginPage: React.FC = () => {
  const { login } = useApp();
  const [viewMode, setViewMode] = useState<AuthViewMode>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // OTP & Forgot Password state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    const result = await login(trimmedEmail, password);
    setIsSubmitting(false);

    if (!result.success) {
      if (result.requiresOtp) {
        setOtpEmail(result.email || trimmedEmail);
        setOtpCode('');
        setCooldown(30);
        setErrorMessage(null);
        setSuccessMessage(
          result.error || 'Please enter the 6-digit verification OTP sent to your email.'
        );
        setViewMode('verify_login_otp');
        return;
      }
      setErrorMessage(result.error || 'Authentication failed. Please verify your email and password.');
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMessage('Please enter the 6-digit numeric OTP.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.verifyRegisterOtp(otpEmail, cleaned);
      if (res.error || !res.data?.verified) {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
        return;
      }
      if (password) {
        const loginRes = await login(otpEmail, password);
        if (loginRes.success) return;
      }
      setViewMode('login');
      setEmail(otpEmail);
      setSuccessMessage(res.data?.message || 'Email verified successfully. You may now log in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendRegistrationOtp = async () => {
    setErrorMessage(null);
    setIsResending(true);
    try {
      const res = await authApi.resendRegisterOtp(otpEmail);
      if (res.error) {
        setErrorMessage(res.error);
        return;
      }
      setCooldown(30);
      setSuccessMessage(res.data?.message || 'A new 6-digit OTP has been sent to your email.');
    } finally {
      setIsResending(false);
    }
  };

  const handleForgotSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const target = otpEmail.trim().toLowerCase();
    if (!target) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.forgotPasswordSendOtp(target);
      if (res.error) {
        setErrorMessage(res.error);
        return;
      }
      setOtpEmail(target);
      setOtpCode('');
      setCooldown(30);
      setSuccessMessage(
        res.data?.message ||
          'If an active account exists for this email, a password reset OTP has been sent.'
      );
      setViewMode('forgot_verify');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMessage('Please enter the 6-digit numeric OTP.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.forgotPasswordVerifyOtp(otpEmail, cleaned);
      if (res.error || !res.data?.verified) {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
        return;
      }
      setResetToken(res.data?.reset_token || '');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccessMessage('OTP verified. Please set your new password.');
      setViewMode('forgot_reset');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (newPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.resetPassword({
        email: otpEmail,
        new_password: newPassword,
        ...(resetToken ? { reset_token: resetToken } : { otp: otpCode }),
      });
      if (res.error) {
        setErrorMessage(res.error);
        return;
      }
      setEmail(otpEmail);
      setPassword('');
      setViewMode('login');
      setSuccessMessage(
        res.data?.message ||
          'Password has been reset successfully. You may now log in with your new password.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const goToLogin = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setViewMode('login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0D1B2A] via-[#1B263B] to-[#0D1B2A] flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-0 -left-40 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header / Brand */}
      <div className="w-full max-w-lg text-center mb-6">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/10 p-1 shadow-xl shadow-blue-900/40 mb-3 overflow-hidden">
          <img
            src="/app_logo.png"
            alt="Attendance Tracker"
            className="w-full h-full object-contain rounded-xl"
          />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Attendance Tracker
        </h1>
        <p className="text-slate-300 text-sm mt-1 font-medium">
          Attendance Management Portal
        </p>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-6 sm:p-8">
        {viewMode === 'login' && (
          <>
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900">Sign in to your account</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your credentials to access your assigned portal workspace.
              </p>
            </div>

            {successMessage && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition disabled:opacity-50"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpEmail(email.trim());
                      setErrorMessage(null);
                      setSuccessMessage(null);
                      setViewMode('forgot_send');
                    }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isSubmitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={isSubmitting}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 transition cursor-pointer disabled:opacity-50"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold rounded-lg text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 group disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Logging in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </>
        )}

        {viewMode === 'verify_login_otp' && (
          <>
            <div className="mb-5 flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                <MailCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Verify Your Email</h2>
                <p className="text-xs text-slate-500">{otpEmail}</p>
              </div>
            </div>

            {successMessage && (
              <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  6-Digit Email OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-center text-lg font-mono font-bold tracking-[0.4em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={isResending || cooldown > 0}
                  onClick={handleResendRegistrationOtp}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 disabled:text-slate-400 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                  <span>{cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}</span>
                </button>
                <button
                  type="button"
                  onClick={goToLogin}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmitting ? 'Verifying...' : 'Verify & Sign In'}</span>
              </button>
            </form>
          </>
        )}

        {(viewMode === 'forgot_send' || viewMode === 'forgot_verify' || viewMode === 'forgot_reset') && (
          <>
            <div className="mb-5 flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Reset Password</h2>
                <p className="text-xs text-slate-500">
                  {viewMode === 'forgot_send' && 'Step 1 of 3: Enter your account email to receive an OTP.'}
                  {viewMode === 'forgot_verify' && `Step 2 of 3: Enter the 6-digit OTP sent to ${otpEmail}.`}
                  {viewMode === 'forgot_reset' && `Step 3 of 3: Set a new password for ${otpEmail}.`}
                </p>
              </div>
            </div>

            {successMessage && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {viewMode === 'forgot_send' && (
              <form onSubmit={handleForgotSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Registered Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={goToLogin}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs shadow-sm flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'Sending...' : 'Send Reset OTP'}</span>
                  </button>
                </div>
              </form>
            )}

            {viewMode === 'forgot_verify' && (
              <form onSubmit={handleForgotVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    6-Digit Reset OTP
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-center text-lg font-mono font-bold tracking-[0.4em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={isResending || cooldown > 0}
                    onClick={async () => {
                      setIsResending(true);
                      setErrorMessage(null);
                      try {
                        const r = await authApi.forgotPasswordSendOtp(otpEmail);
                        if (r.error) setErrorMessage(r.error);
                        else {
                          setCooldown(30);
                          setSuccessMessage('A new reset OTP has been sent.');
                        }
                      } finally {
                        setIsResending(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 disabled:text-slate-400 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                    <span>{cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToLogin}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmitting ? 'Verifying...' : 'Verify OTP'}</span>
                </button>
              </form>
            )}

            {viewMode === 'forgot_reset' && (
              <form onSubmit={handleForgotResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((p) => !p)}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showNewPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={goToLogin}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs shadow-sm flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'Resetting...' : 'Reset Password'}</span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {/* Employee Role Notice */}
        <div className="mt-5 pt-4 border-t border-slate-100 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2.5 leading-relaxed">
          <Lock className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-800">Notice for Employees:</strong>
            <p className="mt-0.5 text-slate-500">
              Employees cannot log in to this web admin portal. Please record attendance and submit requests through the official mobile application.
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-6 text-center text-xs text-slate-300 font-medium tracking-wide flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3">
        <span>Designed and Developed by IT Team, TJB</span>
        <span className="hidden sm:inline text-slate-500">&bull;</span>
        <a
          href="/privacy-policy"
          onClick={(e) => {
            e.preventDefault();
            window.history.pushState(null, '', '/privacy-policy');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
          className="text-sky-300 hover:text-white underline underline-offset-4 transition"
        >
          Privacy Policy
        </a>
      </div>
    </div>
  );
};
