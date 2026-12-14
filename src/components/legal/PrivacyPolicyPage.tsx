import React from 'react';
import {
  ShieldCheck,
  MapPin,
  Lock,
  Database,
  Smartphone,
  UserCheck,
  Mail,
  ArrowLeft,
} from 'lucide-react';

interface PrivacyPolicyPageProps {
  onBack?: () => void;
}

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({ onBack }) => {
  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    window.history.pushState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Top Header */}
      <header className="bg-[#0D1B2A] text-white border-b border-[#1B263B]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-white/10 p-1 flex-shrink-0 overflow-hidden border border-white/15">
              <img
                src="/app_logo.png"
                alt="Attendance Tracker by TJB"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                Privacy Policy — Attendance Tracker by TJB
              </h1>
              <p className="text-xs text-slate-300 font-mono mt-0.5">
                Package: com.tjb.attendance_tracker &bull; Effective Date: 14 Dec 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition self-start sm:self-auto cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Portal</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-7 space-y-6 text-sm leading-relaxed text-slate-700">
          {/* 1. Overview & Scope */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-5 h-5 text-blue-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">1. Overview &amp; Scope</h2>
            </div>
            <p>
              <strong>Attendance Tracker by TJB</strong> (<code>com.tjb.attendance_tracker</code>)
              is the official employee attendance and workforce management application and portal for{' '}
              <strong>Tripura Jal Board (TJB)</strong>. This Privacy Policy explains how employee
              information, attendance records, and location data are collected, used, stored, and
              protected across our mobile application and web administration portal.
            </p>
          </section>

          <hr className="border-slate-100" />

          {/* 2. Information We Collect */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900">
              <Database className="w-5 h-5 text-indigo-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">2. Information We Collect</h2>
            </div>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Employee Account Details:</strong> Full name, employee code, official email
                address, mobile number, designation, assigned office, Date of Birth (DOB), Date of
                Joining (DOJ), and optional profile photo.
              </li>
              <li>
                <strong>Work &amp; Attendance Logs:</strong> Check-in and check-out timestamps, break
                start/end durations, field work destinations and reasons, leave applications, and
                overtime entries.
              </li>
              <li>
                <strong>Location Data:</strong> Precise GPS coordinates (latitude, longitude, and
                accuracy) used solely for verifying office geofence presence.
              </li>
            </ul>
          </section>

          <hr className="border-slate-100" />

          {/* 3. Location & Background Geofence Usage */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900">
              <MapPin className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">
                3. Location &amp; Background Geofence Usage
              </h2>
            </div>
            <p>
              Location is verified strictly against the employee&apos;s assigned office geofence (
              <strong>100 m radius</strong>) during:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Shift check-in and check-out.</li>
              <li>Ending breaks or official field work visits.</li>
              <li>
                Active working shifts, to detect exit from the office geofence area for automatic
                break tracking.
              </li>
            </ul>
            <p className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-xs font-medium">
              GPS tracking stops immediately upon check-out or sign-out and is never used off-duty
              or for advertising.
            </p>
          </section>

          <hr className="border-slate-100" />

          {/* 4. Permissions Used */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900">
              <Smartphone className="w-5 h-5 text-amber-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">4. App Permissions Used</h2>
            </div>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Location (Fine, Coarse, Background):</strong> Used exclusively for
                geofence attendance verification and active-shift break detection.
              </li>
              <li>
                <strong>Camera / Photos:</strong> Used only when an employee voluntarily uploads or
                updates their profile picture.
              </li>
              <li>
                <strong>Notifications:</strong> Used for shift reminders, leave/overtime status
                updates, and official TJB announcements.
              </li>
              <li>
                <strong>Internet Access:</strong> Required to sync attendance, leave, and profile
                records securely with TJB servers.
              </li>
            </ul>
          </section>

          <hr className="border-slate-100" />

          {/* 5. Data Storage, Security & Sharing */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900">
              <Lock className="w-5 h-5 text-cyan-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">5. Data Storage, Security &amp; Sharing</h2>
            </div>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                All data is transmitted over encrypted <strong>HTTPS/TLS</strong> with{' '}
                <strong>JWT authentication</strong> to Tripura Jal Board&apos;s backend (
                <code>attendancetrackerbackend.tripurajalboard.com</code>) and authorized Supabase
                storage.
              </li>
              <li>
                <strong>No employee data is sold or shared</strong> with advertisers, ad SDKs, or
                third-party data brokers.
              </li>
              <li>
                Only authorized Tripura Jal Board Office Admins and Super Admins can view
                attendance, leave, and field-work records for official HR and workforce
                administration.
              </li>
            </ul>
          </section>

          <hr className="border-slate-100" />

          {/* 6. Data Retention, Corrections & Account Deletion */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900">
              <UserCheck className="w-5 h-5 text-purple-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">
                6. Data Retention, Corrections &amp; Account Deletion
              </h2>
            </div>
            <p>
              Attendance and employee records are retained while employment/service records with
              Tripura Jal Board remain active and as required by departmental record policies.
              Employees can edit eligible profile details in the mobile app or contact their TJB
              Office Administrator or the TJB IT Team for data corrections, profile photo removal,
              or account deactivation/deletion requests.
            </p>
          </section>

          <hr className="border-slate-100" />

          {/* 7. Contact Us */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900">
              <Mail className="w-5 h-5 text-rose-600 flex-shrink-0" />
              <h2 className="text-base font-extrabold">7. Contact Us</h2>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">IT Team, Tripura Jal Board</p>
              <p>Sakuntala Rd, Sadar, Agartala, Tripura 799001</p>
              <p>
                Email:{' '}
                <a
                  href="mailto:support.tjb2026@gmail.com"
                  className="text-blue-600 hover:underline font-medium"
                >
                  support.tjb2026@gmail.com
                </a>
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-slate-400">
        &copy; {new Date().getFullYear()} Tripura Jal Board &bull; Attendance Tracker by TJB
      </footer>
    </div>
  );
};
