'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import videojs from 'video.js';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch, PlaybackManifestResponse, ResolvedAdBreak } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

type PlayerPhase = 'PRE_ROLL' | 'MAIN' | 'MID_ROLL' | 'POST_ROLL' | 'ENDED';

interface EventLogEntry {
  id: string;
  time: string;
  eventType: string;
  adType: string;
  source: string;
  deduplicated: boolean;
  burnedPkr?: number;
  ivtReason?: string | null;
}

function getSourceMimeType(url: string): string {
  if (url.includes('.m3u8')) return 'application/x-mpegURL';
  return 'video/mp4';
}

function formatMmSs(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, Math.floor(sec % 60));
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HybridAdPlayer({
  manifest,
  onReloadManifest,
  debugSlot,
}: {
  manifest: PlaybackManifestResponse;
  onReloadManifest?: () => void;
  debugSlot?: 'inline' | 'hidden';
}) {
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<Player | null>(null);

  const [phase, setPhase] = useState<PlayerPhase>(manifest.ads.preRoll ? 'PRE_ROLL' : 'MAIN');
  const [activeLinearAd, setActiveLinearAd] = useState<ResolvedAdBreak | null>(
    manifest.ads.preRoll,
  );
  const [adTotalSec, setAdTotalSec] = useState<number>(
    manifest.ads.preRoll?.durationSeconds ?? 15,
  );
  const [adRemainingSec, setAdRemainingSec] = useState<number>(
    manifest.ads.preRoll?.durationSeconds ?? 15,
  );
  const [activeLBand, setActiveLBand] = useState<ResolvedAdBreak | null>(null);
  const [lBandRemainingSec, setLBandRemainingSec] = useState<number>(0);
  const [offerModalOpen, setOfferModalOpen] = useState(false);

  const [debugOpen, setDebugOpen] = useState(true);
  const [eventLogs, setEventLogs] = useState<EventLogEntry[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [watermarkPosIdx, setWatermarkPosIdx] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const errorRetriedRef = useRef<boolean>(false);

  // Periodically shift forensic session watermark across safe zones every 25s (anti-screen-record leak tracing)
  useEffect(() => {
    const id = window.setInterval(() => {
      setWatermarkPosIdx((i) => (i + 1) % 4);
    }, 25000);
    return () => window.clearInterval(id);
  }, []);

  const phaseRef = useRef<PlayerPhase>(phase);
  const resumeTimeRef = useRef<number>(0);
  const playedMidRollsRef = useRef<Set<number>>(new Set());
  const playedLBandsRef = useRef<Set<number>>(new Set());
  const impressionFiredTokensRef = useRef<Set<string>>(new Set());
  const sessionIdRef = useRef<string>(`sess_${Math.random().toString(36).slice(2, 12)}`);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const attemptAutoplay = useCallback((player: Player) => {
    const playPromise = player.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        player.muted(true);
        setAutoplayMuted(true);
        void player.play()?.catch(() => {});
      });
    }
  }, []);

  const reportAdEvent = useCallback(
    async (
      adBreak: ResolvedAdBreak,
      eventType: 'IMPRESSION' | 'COMPLETE' | 'SKIP' | 'CLICK',
    ) => {
      // Anti-View-Farm client gate: skip automated headless browsers (webdriver) and background tabs
      if (typeof window !== 'undefined') {
        if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return;
        if (eventType === 'IMPRESSION' && document.visibilityState !== 'visible') return;
      }
      if (!adBreak.impressionToken) return;

      try {
        const res = await apiFetch<{
          recorded: boolean;
          deduplicated: boolean;
          burnedPkr?: number;
          ivtReason?: string | null;
        }>('/ads/events', {
          method: 'POST',
          body: JSON.stringify({
            videoId: manifest.videoId,
            slotId: adBreak.slotId || undefined,
            bidId: adBreak.bidId,
            campaignId: adBreak.campaignId,
            creativeId: adBreak.creativeId,
            impressionToken: adBreak.impressionToken,
            sessionId: sessionIdRef.current,
            eventType,
          }),
        });
        setEventLogs((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            time: new Date().toLocaleTimeString(),
            eventType,
            adType: adBreak.adType,
            source: adBreak.source,
            deduplicated: res.deduplicated,
            burnedPkr: res.burnedPkr,
            ivtReason: res.ivtReason,
          },
          ...prev.slice(0, 29),
        ]);
      } catch {
        // Non-blocking telemetry
      }
    },
    [manifest.videoId],
  );

  const fetchFreshStreamUrl = useCallback(
    async (creativeId?: string): Promise<string | null> => {
      try {
        const res = await apiFetch<{ hlsManifestUrl: string }>(
          `/playback/${manifest.videoId}/refresh-stream`,
          {
            method: 'POST',
            body: JSON.stringify(creativeId ? { creativeId } : {}),
          },
        );
        return res.hlsManifestUrl || null;
      } catch {
        return null;
      }
    },
    [manifest.videoId],
  );

  const loadMainContent = useCallback(
    (startAtSeconds = 0, useFreshToken = false) => {
      const player = playerRef.current;
      setPhase('MAIN');
      phaseRef.current = 'MAIN';
      setActiveLinearAd(null);
      setPlaybackError(null);
      errorRetriedRef.current = false;

      if (!player) return;
      player.controls(true);

      const applySrc = (url: string) => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;
        playerRef.current.src({
          src: url,
          type: getSourceMimeType(url),
        });
        playerRef.current.one('loadedmetadata', () => {
          if (playerRef.current && !playerRef.current.isDisposed() && startAtSeconds > 0) {
            playerRef.current.currentTime(startAtSeconds);
          }
          if (playerRef.current && !playerRef.current.isDisposed()) {
            attemptAutoplay(playerRef.current);
          }
        });
        attemptAutoplay(playerRef.current);
      };

      if (useFreshToken) {
        void fetchFreshStreamUrl().then((fresh) => {
          applySrc(fresh || manifest.hlsManifestUrl);
        });
      } else {
        applySrc(manifest.hlsManifestUrl);
      }
    },
    [manifest.hlsManifestUrl, attemptAutoplay, fetchFreshStreamUrl],
  );

  const startLinearAd = useCallback(
    (adBreak: ResolvedAdBreak, nextPhase: 'PRE_ROLL' | 'MID_ROLL' | 'POST_ROLL') => {
      const player = playerRef.current;
      const dur = adBreak.durationSeconds ?? 15;
      setPhase(nextPhase);
      phaseRef.current = nextPhase;
      setActiveLinearAd(adBreak);
      setActiveLBand(null);
      setAdTotalSec(dur);
      setAdRemainingSec(dur);
      setPlaybackError(null);
      errorRetriedRef.current = false;
      // MRC Viewability: IMPRESSION fires after >= 2s of visible playback (handled in effect below)

      if (!player) return;

      if (adBreak.source === 'VAST_FALLBACK' || !adBreak.mediaUrl) {
        player.pause();
        player.controls(false);
        return;
      }

      player.controls(false);
      const applyAdSrc = (url: string) => {
        if (!playerRef.current || playerRef.current.isDisposed()) return;
        playerRef.current.src({
          src: url,
          type: getSourceMimeType(url),
        });
        playerRef.current.one('loadedmetadata', () => {
          if (playerRef.current && !playerRef.current.isDisposed()) {
            attemptAutoplay(playerRef.current);
          }
        });
        attemptAutoplay(playerRef.current);
      };

      // Refresh signed ad URL just-in-time on MID_ROLL / POST_ROLL transitions
      if (nextPhase !== 'PRE_ROLL' && adBreak.creativeId) {
        void fetchFreshStreamUrl(adBreak.creativeId).then((fresh) => {
          applyAdSrc(fresh || adBreak.mediaUrl!);
        });
      } else {
        applyAdSrc(adBreak.mediaUrl);
      }
    },
    [attemptAutoplay, fetchFreshStreamUrl],
  );

  const finishLinearAd = useCallback(
    (reason: 'COMPLETE' | 'SKIP') => {
      const currentAd = activeLinearAd;
      const currentPhase = phaseRef.current;
      if (currentAd) {
        void reportAdEvent(currentAd, reason);
      }

      if (currentPhase === 'PRE_ROLL') {
        loadMainContent(0, true);
      } else if (currentPhase === 'MID_ROLL') {
        loadMainContent(resumeTimeRef.current, true);
      } else if (currentPhase === 'POST_ROLL') {
        setPhase('ENDED');
        phaseRef.current = 'ENDED';
        setActiveLinearAd(null);
      }
    },
    [activeLinearAd, loadMainContent, reportAdEvent],
  );

  const triggerLBand = useCallback((lBand: ResolvedAdBreak) => {
    const duration = Math.min(15, Math.max(10, lBand.durationSeconds ?? 12));
    setActiveLBand(lBand);
    setLBandRemainingSec(duration);
  }, []);

  // MRC Viewability for L-Band: fire IMPRESSION only after 2s visible on screen
  useEffect(() => {
    if (!activeLBand || !activeLBand.impressionToken) return;
    const tok = activeLBand.impressionToken;
    if (impressionFiredTokensRef.current.has(tok)) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'visible' && !impressionFiredTokensRef.current.has(tok)) {
        impressionFiredTokensRef.current.add(tok);
        void reportAdEvent(activeLBand, 'IMPRESSION');
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [activeLBand, reportAdEvent]);

  useEffect(() => {
    const container = videoContainerRef.current;
    if (!container) return;

    playedMidRollsRef.current = new Set();
    playedLBandsRef.current = new Set();
    resumeTimeRef.current = 0;
    setActiveLBand(null);
    setLBandRemainingSec(0);

    container.innerHTML = '';
    const videoEl = document.createElement('video');
    videoEl.className = 'video-js vjs-big-play-centered';
    videoEl.setAttribute('playsinline', 'true');
    container.appendChild(videoEl);

    const player = videojs(videoEl, {
      autoplay: true,
      controls: true,
      responsive: true,
      fluid: false,
      preload: 'auto',
      html5: { vhs: { overrideNative: true } },
    });
    playerRef.current = player;

    if (manifest.ads.preRoll) {
      startLinearAd(manifest.ads.preRoll, 'PRE_ROLL');
    } else {
      loadMainContent(0);
    }

    return () => {
      if (playerRef.current && !playerRef.current.isDisposed()) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, [manifest, loadMainContent, startLinearAd]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onTimeUpdate = () => {
      if (phaseRef.current !== 'MAIN') {
        if (
          phaseRef.current === 'PRE_ROLL' ||
          phaseRef.current === 'MID_ROLL' ||
          phaseRef.current === 'POST_ROLL'
        ) {
          const cur = Math.floor(player.currentTime() || 0);
          const rawDur = player.duration();
          const realDur =
            typeof rawDur === 'number' && Number.isFinite(rawDur) && rawDur > 1
              ? Math.round(rawDur)
              : null;
          if (realDur) {
            setAdTotalSec(realDur);
            setAdRemainingSec(Math.max(0, realDur - cur));
          } else {
            setAdRemainingSec((prev) => Math.max(0, prev));
          }
        }
        return;
      }
      const t = Math.floor(player.currentTime() || 0);
      setCurrentTime(t);

      for (const mid of manifest.ads.midRolls) {
        const ts = mid.timestampSeconds;
        if (ts !== null && t >= ts && !playedMidRollsRef.current.has(ts)) {
          playedMidRollsRef.current.add(ts);
          resumeTimeRef.current = player.currentTime() || ts;
          startLinearAd(mid, 'MID_ROLL');
          return;
        }
      }

      for (const lb of manifest.ads.lBands) {
        const ts = lb.timestampSeconds;
        if (ts !== null && t >= ts && !playedLBandsRef.current.has(ts)) {
          playedLBandsRef.current.add(ts);
          triggerLBand(lb);
          return;
        }
      }
    };

    const onEnded = () => {
      if (phaseRef.current === 'MAIN') {
        if (manifest.ads.postRoll) {
          startLinearAd(manifest.ads.postRoll, 'POST_ROLL');
        } else {
          setPhase('ENDED');
          phaseRef.current = 'ENDED';
        }
      } else if (
        phaseRef.current === 'PRE_ROLL' ||
        phaseRef.current === 'MID_ROLL' ||
        phaseRef.current === 'POST_ROLL'
      ) {
        finishLinearAd('COMPLETE');
      }
    };

    const onError = () => {
      const err = player.error();
      if (!err) return;
      if (!errorRetriedRef.current) {
        errorRetriedRef.current = true;
        if (phaseRef.current === 'MAIN') {
          void fetchFreshStreamUrl().then((fresh) => {
            if (fresh && playerRef.current && !playerRef.current.isDisposed()) {
              playerRef.current.src({ src: fresh, type: getSourceMimeType(fresh) });
              attemptAutoplay(playerRef.current);
            } else {
              setPlaybackError('Stream session expired or interrupted. Click Retry to resume.');
            }
          });
          return;
        }
        // Ad stream failed — skip gracefully into main content so viewer is never stuck!
        finishLinearAd('COMPLETE');
        return;
      }
      setPlaybackError(err.message || 'Unable to load video stream. Click Retry to try again.');
    };

    player.on('timeupdate', onTimeUpdate);
    player.on('ended', onEnded);
    player.on('error', onError);
    return () => {
      player.off('timeupdate', onTimeUpdate);
      player.off('ended', onEnded);
      player.off('error', onError);
    };
  }, [manifest, finishLinearAd, startLinearAd, triggerLBand, fetchFreshStreamUrl, attemptAutoplay]);

  // Wall-clock countdown ONLY for VAST_FALLBACK (real HLS ads sync directly from Video.js timeupdate & ended)
  useEffect(() => {
    if (!activeLinearAd) return;
    if (activeLinearAd.source !== 'VAST_FALLBACK' && activeLinearAd.mediaUrl) return;

    const timer = window.setInterval(() => {
      setAdRemainingSec((rem) => Math.max(0, rem - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeLinearAd]);

  useEffect(() => {
    if (!activeLinearAd) return;
    if (activeLinearAd.source !== 'VAST_FALLBACK' && activeLinearAd.mediaUrl) return;
    if (adRemainingSec === 0) {
      finishLinearAd('COMPLETE');
    }
  }, [activeLinearAd, adRemainingSec, finishLinearAd]);

  useEffect(() => {
    if (!activeLBand) return;
    const timer = window.setInterval(() => {
      setLBandRemainingSec((rem) => Math.max(0, rem - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeLBand]);

  useEffect(() => {
    if (!activeLBand) return;
    if (lBandRemainingSec === 0) {
      void reportAdEvent(activeLBand, 'COMPLETE');
      setActiveLBand(null);
    }
  }, [activeLBand, lBandRemainingSec, reportAdEvent]);

  const isSqueezed = activeLBand !== null && phase === 'MAIN';
  const adElapsed = Math.max(0, adTotalSec - adRemainingSec);
  const adProgressPct = adTotalSec > 0 ? Math.min(100, (adElapsed / adTotalSec) * 100) : 0;

  // MRC Viewability for Linear Video Ads: fire IMPRESSION only once adElapsed >= 2s in a visible tab
  useEffect(() => {
    if (!activeLinearAd || !activeLinearAd.impressionToken) return;
    if (adElapsed < 2) return;
    const tok = activeLinearAd.impressionToken;
    if (impressionFiredTokensRef.current.has(tok)) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    impressionFiredTokensRef.current.add(tok);
    void reportAdEvent(activeLinearAd, 'IMPRESSION');
  }, [activeLinearAd, adElapsed, reportAdEvent]);

  // Finalized Skip Matrix: skip button ONLY appears if skipAfterSeconds is set (e.g. 30s on GOLD Mid-Roll >30s, 30s on PLATINUM Pre-Roll >30s, 15s on Post-Roll >15s)
  const skipAfterSeconds = activeLinearAd?.skipAfterSeconds ?? null;
  const skipUnlocked = skipAfterSeconds !== null && adElapsed >= skipAfterSeconds;
  const skipRemainingSec =
    skipAfterSeconds !== null ? Math.max(0, skipAfterSeconds - adElapsed) : null;

  const fallbackLBand: ResolvedAdBreak = manifest.ads.lBands[0] || {
    slotId: null,
    adType: 'L_BAND_STATIC',
    inventoryTier: 'TIER_B',
    timestampSeconds: currentTime,
    skipAfterSeconds: null,
    source: 'CAMPAIGN_AUCTION',
    title: 'Mehr Chai — A warmer pause.',
    clickThroughUrl: 'https://tapaltea.com',
    durationSeconds: 12,
  };

  const sampleLinearAd: ResolvedAdBreak = manifest.ads.midRolls[0] ||
    manifest.ads.preRoll || {
      slotId: null,
      adType: 'MID_ROLL',
      inventoryTier: 'TIER_AB',
      timestampSeconds: 0,
      skipAfterSeconds: manifest.viewerTier === 'GOLD' ? 30 : null,
      source: 'CAMPAIGN_AUCTION',
      title: 'Sponsored Commercial',
      mediaUrl: manifest.hlsManifestUrl,
      durationSeconds: 37,
    };

  const sourceLabel = (ad: ResolvedAdBreak) => {
    if (ad.source === 'CAMPAIGN_AUCTION') {
      return ad.advertiserName
        ? `${ad.advertiserName}${ad.cpmCredits ? ` • ${ad.cpmCredits} Cr CPM` : ''}`
        : 'Campaign Auction';
    }
    if (ad.source === 'LOCAL_BID') return 'Local Sponsor';
    if (ad.source === 'SPONSOR_BUMPER') return 'Platinum Bumper';
    return 'VAST Fallback';
  };

  return (
    <div className="space-y-5">
      {/* Full-Width 16:9 Cinema Stage (Figma 2:41 / 2:44 / 2:47) */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#2e2e32] bg-[#050607] shadow-2xl">
        {/* Dev Preview Mode Switcher Pill */}
        {process.env.NODE_ENV !== 'production' && (
          <div className="absolute left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#2e2e32] bg-[#0f0f0f]/90 p-1 text-[11px] backdrop-blur">
            <span className="px-2 font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">
              PREVIEW
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveLBand(null);
                loadMainContent(currentTime);
              }}
              className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                phase === 'MAIN' && !isSqueezed
                  ? 'bg-[#f9fafb] text-[#0f0f0f]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => startLinearAd(sampleLinearAd, 'MID_ROLL')}
              className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                activeLinearAd !== null
                  ? 'bg-[#f59e0b] text-[#0f0f0f]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Video Ad
            </button>
            <button
              type="button"
              onClick={() => {
                if (phase !== 'MAIN') loadMainContent(currentTime);
                triggerLBand(fallbackLBand);
              }}
              className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                isSqueezed
                  ? 'bg-[#e50914] text-white'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              L-Band
            </button>
          </div>
        )}

        {/* Animated Video Container: 100% -> exact 79.5% × 82.5% cutout top-left during L-Band */}
        <div
          className={`absolute left-0 top-0 z-20 overflow-hidden bg-black transition-all duration-700 ease-in-out ${
            isSqueezed ? 'h-[82.5%] w-[79.5%] shadow-2xl' : 'h-full w-full'
          }`}
        >
          <div ref={videoContainerRef} className="h-full w-full" />

          {/* Subtle Periodically Shifting Forensic Session Watermark (Anti-Leak Traceability) */}
          {phase === 'MAIN' && manifest.watermark && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute z-30 select-none font-mono text-[10px] font-semibold tracking-widest text-white/25 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] transition-all duration-1000 ${
                watermarkPosIdx === 0
                  ? 'right-4 top-12'
                  : watermarkPosIdx === 1
                    ? 'bottom-16 left-5'
                    : watermarkPosIdx === 2
                      ? 'left-5 top-12'
                      : 'bottom-16 right-4'
              }`}
            >
              {manifest.watermark.code}
            </div>
          )}

          {autoplayMuted && (
            <button
              type="button"
              onClick={() => {
                const p = playerRef.current;
                if (p) {
                  p.muted(false);
                  p.volume(1);
                }
                setAutoplayMuted(false);
              }}
              className="absolute bottom-14 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-[#e50914]/60 bg-[#0f0f0f]/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur transition hover:bg-[#e50914]"
            >
              <VolumeX className="h-3.5 w-3.5" />
              Click to Unmute
            </button>
          )}

          {playbackError && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 p-6 text-center backdrop-blur-sm">
              <div className="max-w-sm space-y-3 rounded-2xl border border-[#e50914]/40 bg-[#18181b] p-5">
                <p className="text-sm font-bold text-[#f9fafb]">Playback Interrupted</p>
                <p className="text-xs text-[#a1a1aa]">{playbackError}</p>
                <button
                  type="button"
                  onClick={() => loadMainContent(currentTime || resumeTimeRef.current, true)}
                  className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  Retry Playback
                </button>
              </div>
            </div>
          )}

          {/* BEFORE / IN-BETWEEN / AFTER VIDEO AD HUD (Figma 2:44) */}
          {activeLinearAd && (
            <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-5">
              {/* Top-left: Ad · 0:15 + Local Sponsor / VAST Fallback pills */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/80 px-3 py-1 font-mono text-xs font-semibold text-[#f59e0b] ring-1 ring-white/15 backdrop-blur">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f59e0b]" />
                    Ad · 0:{String(adRemainingSec).padStart(2, '0')}
                  </span>
                  <span className="rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-[#f9fafb] ring-1 ring-white/10 backdrop-blur">
                    {sourceLabel(activeLinearAd)}
                  </span>
                  {activeLinearAd.inventoryTier && (
                    <span className="hidden rounded-full bg-[#e50914]/25 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#fca5a5] sm:inline-block">
                      {activeLinearAd.inventoryTier.replace('_', ' ')}
                    </span>
                  )}
                  <span className="hidden rounded-full bg-black/65 px-2.5 py-1 font-mono text-[10px] uppercase text-[#a1a1aa] sm:inline-block">
                    {activeLinearAd.adType.replace('_', '-')}
                  </span>
                </div>

                {activeLinearAd.clickThroughUrl && (
                  <a
                    href={activeLinearAd.clickThroughUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => void reportAdEvent(activeLinearAd, 'CLICK')}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/15 hover:bg-white/15"
                  >
                    Visit Sponsor <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {/* VAST Fallback Center Card (only when no local PKR bid won) */}
              {activeLinearAd.source === 'VAST_FALLBACK' && (
                <div className="mx-auto max-w-lg rounded-xl border border-[#f59e0b]/40 bg-[#18181b]/95 p-5 text-center shadow-2xl backdrop-blur">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#f59e0b]">
                    Programmatic VAST / IMA Fallback
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#f9fafb]">
                    No Local PKR Bid on Slot — Monetizing via Fallback VAST Tag
                  </p>
                  <p className="mt-2 truncate rounded bg-[#0f0f0f] px-2.5 py-1 font-mono text-[10px] text-[#a1a1aa]">
                    {activeLinearAd.vastTagUrl}
                  </p>
                </div>
              )}

              {/* Bottom: Skip Ad Pill + Amber Progress Bar (Figma 2:44) */}
              <div className="space-y-3">
                <div className="flex items-end justify-between">
                  <p className="rounded bg-black/70 px-2.5 py-1 text-xs font-medium text-[#f9fafb]">
                    {activeLinearAd.title || 'Sponsored Advertisement'}
                  </p>

                  {/* Skip button ONLY renders when skipAfterSeconds is reached; NO skip button if non-skippable or ad <= 30s */}
                  {skipAfterSeconds === null ? (
                    <span className="rounded-lg border border-white/10 bg-black/75 px-3 py-1.5 font-mono text-[11px] text-[#a1a1aa] backdrop-blur">
                      Non-skippable ({manifest.viewerTier})
                    </span>
                  ) : skipUnlocked ? (
                    <button
                      type="button"
                      onClick={() => finishLinearAd('SKIP')}
                      className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-white/25 bg-black/90 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur transition hover:border-[#e50914] hover:bg-[#e50914]"
                    >
                      Skip Ad
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className="rounded-lg border border-white/15 bg-black/75 px-3.5 py-1.5 font-mono text-[11px] text-[#d4d4d8] backdrop-blur">
                      Skip unlocks in {skipRemainingSec}s
                    </span>
                  )}
                </div>

                {/* Warm Amber Ad Progress Bar */}
                <div className="space-y-1">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full bg-[#f59e0b] transition-all duration-1000 ease-linear"
                      style={{ width: `${adProgressPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-[11px] text-[#f9fafb]/85">
                    <span>
                      {formatMmSs(adElapsed)} / {formatMmSs(adTotalSec)}
                    </span>
                    <span className="text-[#f59e0b]">Sponsored</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SEAMLESS STATIC L-SHAPED SQUEEZE-BACK AD (Real 16:9 L-Band Creative from MinIO) */}
        <div
          className={`absolute inset-0 z-10 overflow-hidden bg-[#050607] transition-opacity duration-700 ${
            isSqueezed ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {activeLBand?.mediaUrl ? (
            <button
              type="button"
              onClick={() => {
                if (activeLBand) void reportAdEvent(activeLBand, 'CLICK');
                setOfferModalOpen(true);
              }}
              className="relative h-full w-full text-left"
            >
              <img
                src={activeLBand.mediaUrl}
                alt={activeLBand.title || 'L-Band Advertisement'}
                className="h-full w-full object-fill"
              />
              <span className="absolute right-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#f59e0b] ring-1 ring-white/15 backdrop-blur">
                Sponsored · {lBandRemainingSec}s
              </span>
            </button>
          ) : (
            <div className="flex h-full w-full items-end justify-between bg-gradient-to-br from-[#9a4b16] via-[#6e2d0c] to-[#3d1507] p-6">
              <div>
                <p className="font-display text-lg font-extrabold text-[#f9fafb]">
                  {activeLBand?.title || 'Sponsored L-Band'}
                </p>
                <p className="text-xs text-[#ffe8ba]/85">Sponsored · {lBandRemainingSec}s</p>
              </div>
              <button
                type="button"
                onClick={() => setOfferModalOpen(true)}
                className="rounded-full bg-[#f9fafb] px-4 py-2 text-xs font-bold text-[#0f0f0f]"
              >
                Learn More
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sponsor Offer Modal */}
      {offerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b] shadow-2xl">
            <div className="relative h-52 w-full bg-[#0f0f0f]">
              <img
                src={activeLBand?.mediaUrl || DEMO_ART.sponsorChai}
                alt={activeLBand?.title || 'Sponsor Offer'}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setOfferModalOpen(false)}
                className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#f59e0b]">
                SPONSORED • L-BAND OFFER
              </p>
              <h3 className="font-display text-xl font-extrabold text-[#f9fafb]">
                {activeLBand?.title || 'Sponsored Brand Offer'}
              </h3>
              <p className="text-xs text-[#a1a1aa]">
                Exclusive offer featured during Strym L-Band squeeze-back playback.
              </p>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOfferModalOpen(false)}
                  className="flex-1 rounded-lg bg-[#27272a] py-2.5 text-xs font-semibold text-[#f9fafb] hover:bg-[#3f3f46]"
                >
                  Back to playback
                </button>
                {activeLBand?.clickThroughUrl && (
                  <a
                    href={activeLBand.clickThroughUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#e50914] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    Shop Now <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ad Manifest Debug Drawer (Figma 2:41 / 2:47) */}
      {debugSlot !== 'hidden' && process.env.NODE_ENV !== 'production' && (
        <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDebugOpen((v) => !v)}
              className="flex items-center gap-2 font-mono text-xs font-semibold text-[#f9fafb]"
            >
              <Activity className="h-4 w-4 text-[#e50914]" />
              Ad Manifest Debug Drawer
              <span className="rounded bg-[#27272a] px-1.5 py-0.5 text-[10px] text-[#a1a1aa]">
                DEV
              </span>
              {debugOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {onReloadManifest && (
              <button
                type="button"
                onClick={onReloadManifest}
                className="rounded border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 font-mono text-[11px] text-[#a1a1aa] hover:text-white"
              >
                Reload manifest
              </button>
            )}
          </div>

          {debugOpen && (
            <div className="mt-4 space-y-3">
              {/* 3-Col Summary Strip */}
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-3 text-xs">
                <div>
                  <p className="text-[10px] text-[#a1a1aa]">Tier</p>
                  <p className="mt-0.5 font-mono font-bold text-[#f9fafb]">{manifest.viewerTier}</p>
                </div>
                <div>
                  <p className="text-[10px] text-[#a1a1aa]">Winning Auction Leader</p>
                  <p className="mt-0.5 truncate font-semibold text-[#22c55e]">
                    {manifest.ads.preRoll?.source === 'CAMPAIGN_AUCTION'
                      ? `${manifest.ads.preRoll.advertiserName || manifest.ads.preRoll.title} (${manifest.ads.preRoll.cpmCredits ?? 0} Cr CPM)`
                      : manifest.ads.preRoll?.source === 'LOCAL_BID'
                        ? manifest.ads.preRoll.title
                        : 'VAST Fallback / None'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#a1a1aa]">Active Phase</p>
                  <p className="mt-0.5 font-mono text-[#f59e0b]">
                    {isSqueezed ? 'L_BAND_ACTIVE' : phase} ({formatMmSs(currentTime)})
                  </p>
                </div>
              </div>

              {/* Active Breakpoint Pills */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-[#a1a1aa]">Active schedule:</span>
                {manifest.ads.preRoll && (
                  <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[#f9fafb]">
                    00:00 Pre-Roll [{manifest.ads.preRoll.inventoryTier || 'TIER_A'}] (
                    {manifest.ads.preRoll.skipAfterSeconds
                      ? `Skip @${manifest.ads.preRoll.skipAfterSeconds}s`
                      : 'No Skip'}
                    )
                  </span>
                )}
                {manifest.ads.lBands.map((lb, i) => (
                  <span
                    key={`lb-${i}`}
                    className="rounded bg-[#f59e0b]/20 px-2 py-0.5 font-mono text-[#f59e0b]"
                  >
                    {formatMmSs(lb.timestampSeconds || 0)} L-Band [{lb.inventoryTier || 'TIER_B'}]
                  </span>
                ))}
                {manifest.ads.midRolls.map((mr, i) => (
                  <span
                    key={`mr-${i}`}
                    className="rounded bg-[#e50914]/20 px-2 py-0.5 font-mono text-[#f9fafb]"
                  >
                    {formatMmSs(mr.timestampSeconds || 0)} Mid #{i + 1} [
                    {mr.inventoryTier || 'TIER_B'}] (
                    {mr.skipAfterSeconds ? `Skip @${mr.skipAfterSeconds}s` : 'No Skip'})
                  </span>
                ))}
                {manifest.ads.postRoll && (
                  <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[#a1a1aa]">
                    End Post-Roll [TIER_C] (
                    {manifest.ads.postRoll.skipAfterSeconds
                      ? `Skip @${manifest.ads.postRoll.skipAfterSeconds}s`
                      : 'No Skip'}
                    )
                  </span>
                )}
              </div>

              {/* Live Event Log */}
              <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-3 font-mono text-[11px]">
                {eventLogs.length === 0 ? (
                  <p className="text-[#a1a1aa]">
                    LIVE EVENT LOG — waiting for IMPRESSION / COMPLETE / SKIP / CLICK events...
                  </p>
                ) : (
                  eventLogs.map((ev) => (
                    <div key={ev.id} className="flex justify-between text-[#f9fafb]">
                      <span>
                        [{ev.time}] <strong className="text-[#f59e0b]">{ev.eventType}</strong>{' '}
                        {ev.adType} ({ev.source})
                        {ev.ivtReason
                          ? ` • IVT (${ev.ivtReason}) Rs 0`
                          : ev.burnedPkr
                            ? ` • burned Rs ${ev.burnedPkr}`
                            : ''}
                      </span>
                      <span className={ev.deduplicated ? 'text-[#a1a1aa]' : 'text-[#22c55e]'}>
                        {ev.deduplicated ? 'DEDUPED' : '200 OK'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
