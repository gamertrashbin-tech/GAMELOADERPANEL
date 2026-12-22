import React from 'react';
import { Zap, ShoppingBag, ShieldCheck } from 'lucide-react';

export const StoreSkeleton: React.FC = () => {
  return (
    <div className="relative py-8 sm:py-14 animate-fade-in">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">

        {/* Bento header skeleton — hero tile + status tile */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-px bg-white/[0.07] border border-white/[0.08] rounded-2xl overflow-hidden mb-6">
          <div className="md:col-span-8 bg-[#0b101c] px-6 sm:px-10 py-8 sm:py-11 flex flex-col justify-center">
            <div className="h-6 w-48 rounded-lg bg-white/[0.03] border border-white/10 animate-pulse mb-6" />
            <div className="h-10 sm:h-14 w-3/4 max-w-lg rounded-lg bg-white/[0.05] animate-pulse mb-4" />
            <div className="h-4 w-5/6 max-w-md rounded bg-white/[0.03] animate-pulse" />
          </div>
          <div className="md:col-span-4 bg-[#0b101c] px-6 sm:px-7 py-7 space-y-4">
            <div className="h-3 w-24 rounded bg-white/[0.05] animate-pulse" />
            <div className="h-9 w-40 rounded bg-white/[0.07] animate-pulse" />
            <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
              <div className="h-3 w-32 rounded bg-white/[0.04] animate-pulse" />
              <div className="h-3 w-36 rounded bg-white/[0.04] animate-pulse" />
            </div>
          </div>
        </div>

        {/* Store Purchase Card skeleton — flat panel with mono step tiles */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0b101c] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-7 px-6 sm:px-8 py-7 md:border-r border-white/[0.08] space-y-7">

              {/* STEP 1: Select Product */}
              <div className="flex items-start gap-4">
                <span className="mt-0.5 shrink-0 w-9 h-9 rounded-lg border border-white/10 bg-white/[0.03] flex items-center justify-center font-mono text-[13px] font-bold text-emerald-400 animate-pulse">01</span>
                <div className="flex-1 space-y-3">
                  <div className="h-3 w-32 rounded bg-slate-800 animate-pulse" />
                  <div className="h-11 rounded-xl bg-white/[0.02] border border-white/10 animate-pulse" />
                </div>
              </div>

              {/* STEP 2: Select Duration */}
              <div className="flex items-start gap-4">
                <span className="mt-0.5 shrink-0 w-9 h-9 rounded-lg border border-white/10 bg-white/[0.03] flex items-center justify-center font-mono text-[13px] font-bold text-emerald-400 animate-pulse">02</span>
                <div className="flex-1 space-y-3">
                  <div className="h-3 w-40 rounded bg-slate-800 animate-pulse" />
                  <div className="h-11 rounded-xl bg-white/[0.02] border border-white/10 animate-pulse" />
                </div>
              </div>

              {/* STEP 3: Coupon */}
              <div className="flex items-start gap-4">
                <span className="mt-0.5 shrink-0 w-9 h-9 rounded-lg border border-white/10 bg-white/[0.03] flex items-center justify-center font-mono text-[13px] font-bold text-emerald-400 animate-pulse">03</span>
                <div className="flex-1 space-y-3">
                  <div className="h-3 w-36 rounded bg-slate-800 animate-pulse" />
                  <div className="h-11 rounded-xl bg-white/[0.02] border border-white/10 animate-pulse" />
                </div>
              </div>

            </div>

            {/* Summary column skeleton */}
            <div className="md:col-span-5 bg-[#080c15] px-6 sm:px-8 py-7 flex flex-col">
              <div className="h-3 w-32 rounded bg-white/[0.05] animate-pulse mb-5" />
              <div className="space-y-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="h-3 w-20 rounded bg-white/[0.04] animate-pulse" />
                    <div className="h-3 w-24 rounded bg-white/[0.06] animate-pulse" />
                  </div>
                ))}
              </div>
              <div className="mt-auto pt-5 border-t border-white/[0.08]">
                <div className="flex items-end justify-between">
                  <div className="h-3 w-24 rounded bg-white/[0.05] animate-pulse" />
                  <div className="h-11 w-36 rounded bg-white/[0.07] animate-pulse" />
                </div>
                <div className="mt-4 h-12 w-full rounded-xl bg-emerald-500/20 border border-emerald-500/20 animate-pulse" />
              </div>
            </div>
          </div>
        </div>

        {/* Info strip skeleton */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-px bg-white/[0.07] border border-white/[0.08] rounded-2xl overflow-hidden">
          {[Zap, ShieldCheck, ShoppingBag].map((Icon, i) => (
            <div key={i} className="bg-[#0b101c] px-5 py-5 flex items-start gap-3.5 animate-pulse">
              <div className="w-9 h-9 shrink-0 rounded-lg border border-white/10 bg-white/[0.03] text-emerald-400/40 flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1 space-y-2">
                <div className="h-3 w-28 rounded bg-white/[0.06]" />
                <div className="h-2.5 w-full max-w-[180px] rounded bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
