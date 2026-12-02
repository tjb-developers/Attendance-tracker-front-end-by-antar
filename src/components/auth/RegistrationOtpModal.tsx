import React, { useState, useEffect } from 'react';
import { authApi } from '../../services/apiClient';
import { MailCheck, AlertTriangle, CheckCircle2, RefreshCw, X, Loader2 } from 'lucide-react';

export interface PendingOtpModalState {
  email: string;
  fullName?: string;
  roleLabel: 'Employee' | 'Office Admin';
  otpSent?: boolean;
  otpExpiresAt?: string | null;
  otpError?: string | null;
}

interface RegistrationOtpModalProps {
  pending: PendingOtpModalState;
  onClose: () => void;
  onVerified?: () => void;
}

export const RegistrationOtpModal: React.FC<RegistrationOtpModalProps> = ({
  pending,
  onClose,
  onVerified,
}) => {
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(30);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otp.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMsg('Please enter the 6-digit numeric OTP.');
      return;
    }
    setErrorMsg(null);
    setVerifying(true);
    try {
      const res = await authApi.verifyRegisterOtp(pending.email, cleaned);
      if (res.error || !res.data?.verified) {
        setErrorMsg(res.error || 'Invalid or expired OTP.');
        return;
      }
      setSuccessMsg(res.data?.message || 'Email verified successfully!');
      onVerified?.();
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    setResending(true);
    try {
      const res = await authApi.resendRegisterOtp(pending.email);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setCooldown(30);
      setSuccessMsg(res.data?.message || 'A new 6-digit OTP has been sent.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] !mt-0 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-fade-in">
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MailCheck className="w-5 h-5 text-sky-400" />
            <div>
              <h3 className="font-bold text-sm sm:text-base">Verify {pending.roleLabel} Email</h3>
              <p className="text-[11px] text-indigo-200 truncate">{pending.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleVerify} className="p-6 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 space-y-1">
            <p className="font-bold">
              {pending.fullName ? `${pending.fullName} created` : 'Account created'} (Email verification pending)
            </p>
            <p className="text-[11px]">
              {pending.otpSent
                ? `A 6-digit OTP was emailed to ${pending.email}.`
                : `Enter the 6-digit OTP or click Resend OTP to email ${pending.email}.`}
            </p>
            {pending.otpExpiresAt && (
              <p className="text-[10px] font-mono text-blue-700">
                Expires: {new Date(pending.otpExpiresAt).toLocaleTimeString()}
              </p>
            )}
          </div>

          {pending.otpError && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>SMTP Notice: {pending.otpError}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1.5">
              6-Digit Email OTP
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-center text-lg font-mono font-bold tracking-[0.4em] text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 disabled:text-slate-400 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>{cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {successMsg ? 'Done' : 'Verify Later'}
              </button>
              {!successMsg && (
                <button
                  type="submit"
                  disabled={verifying}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {verifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{verifying ? 'Verifying...' : 'Verify OTP'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
