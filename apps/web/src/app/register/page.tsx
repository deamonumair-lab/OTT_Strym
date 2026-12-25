'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/context/auth-context';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'VIEWER' | 'CHANNEL_USER' | 'ADVERTISER'>('VIEWER');
  const [viewerTier, setViewerTier] = useState<'FREE' | 'GOLD' | 'PLATINUM'>('FREE');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        fullName,
        email,
        password,
        role,
        viewerTier,
        companyName: role === 'ADVERTISER' ? companyName : undefined,
      });
      router.push('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-[#2e2e32] bg-[#18181b] p-8 shadow-2xl">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e50914] text-white">
          <UserPlus className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-xl font-bold text-[#f9fafb]">Create your Strym account</h1>
          <p className="text-xs text-[#a1a1aa]">Choose Viewer tier, Filmmaker Channel, or Advertiser</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Full Name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Password (8+ chars)</label>
          <input
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Account Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'VIEWER' | 'CHANNEL_USER' | 'ADVERTISER')}
              className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            >
              <option value="VIEWER">Viewer</option>
              <option value="CHANNEL_USER">Channel / Filmmaker</option>
              <option value="ADVERTISER">Advertiser (PKR)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Viewer Tier</label>
            <select
              value={viewerTier}
              onChange={(e) => setViewerTier(e.target.value as 'FREE' | 'GOLD' | 'PLATINUM')}
              className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            >
              <option value="FREE">FREE (Ad-Supported)</option>
              <option value="GOLD">GOLD (Max 2 Mid-Rolls)</option>
              <option value="PLATINUM">PLATINUM (No Mid-Rolls)</option>
            </select>
          </div>
        </div>

        {role === 'ADVERTISER' && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Brand / Company Name</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Engro Foods"
              className="w-full rounded-xl border border-white/10 bg-[#07090d] px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#e50914] py-2.5 text-sm font-semibold text-white transition hover:bg-[#f6121d] disabled:opacity-50"
        >
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-[#a1a1aa]">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-[#e50914] hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
