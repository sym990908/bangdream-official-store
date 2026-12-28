import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface Props {
  onVerified: (passToken: string) => void;
  compact?: boolean;
}

export function SliderCaptcha({ onVerified, compact = false }: Props) {
  const [challenge, setChallenge] = useState<{
    token: string;
    targetY: number;
    width: number;
    height: number;
    pieceSize: number;
    bgDataUrl: string;
  } | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [verified, setVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const startTimeRef = useRef<number>(0);

  const loadChallenge = async () => {
    setLoading(true);
    setVerified(false);
    setOffsetX(0);
    setErrorMsg('');
    try {
      const data = await apiRequest('/api/security/captcha');
      setChallenge(data);
    } catch {
      setErrorMsg('验证码加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChallenge();
  }, []);

  const handleCommit = async () => {
    if (!challenge || verified) return;
    const durationMs = Math.max(250, Date.now() - (startTimeRef.current || Date.now() - 400));
    try {
      const res = await apiRequest<{ valid: boolean; passToken: string }>('/api/security/captcha/verify', {
        method: 'POST',
        body: { token: challenge.token, offsetX, durationMs },
      });
      if (res.valid) {
        setVerified(true);
        setErrorMsg('');
        onVerified(res.passToken);
      }
    } catch {
      setErrorMsg('拼图位置不匹配，请重试');
      setTimeout(() => loadChallenge(), 600);
    }
  };

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          安全行为验证 / Behavioral Captcha
        </span>
        <button
          type="button"
          onClick={loadChallenge}
          className="text-xs text-slate-500 hover:text-blue-600 flex items-center gap-1"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          换一张
        </button>
      </div>

      {challenge && (
        <div className="relative mx-auto overflow-hidden rounded-lg border border-slate-300 select-none" style={{ width: 300, height: 130 }}>
          <img src={challenge.bgDataUrl} alt="captcha puzzle" className="w-[300px] h-[130px] block pointer-events-none" />
          {/* Movable glowing puzzle block */}
          <div
            style={{
              left: `${offsetX}px`,
              top: `${challenge.targetY}px`,
              width: challenge.pieceSize,
              height: challenge.pieceSize,
            }}
            className={`absolute rounded-lg border-2 shadow-lg transition-colors flex items-center justify-center ${
              verified
                ? 'bg-emerald-500/80 border-emerald-200 text-white'
                : 'bg-sky-400/80 border-white text-slate-900'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          {verified && (
            <div className="absolute inset-0 bg-emerald-950/65 flex items-center justify-center text-emerald-100 text-sm font-bold">
              ✓ 安全验证通过
            </div>
          )}
        </div>
      )}

      <div className="mt-2.5 w-[300px] mx-auto">
        <input
          type="range"
          min={0}
          max={258}
          value={offsetX}
          disabled={verified || !challenge}
          onMouseDown={() => { startTimeRef.current = Date.now(); }}
          onTouchStart={() => { startTimeRef.current = Date.now(); }}
          onChange={(e) => {
            if (!startTimeRef.current) startTimeRef.current = Date.now();
            setOffsetX(Number(e.target.value));
          }}
          onMouseUp={handleCommit}
          onTouchEnd={handleCommit}
          className="w-full accent-blue-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
          aria-label="拖动滑块对齐缺口"
        />
        <div className="flex justify-between text-[11px] text-slate-500 mt-1">
          <span>{verified ? '验证通过，可继续提交' : '向右拖动滑块对齐蓝色虚线框'}</span>
          {errorMsg && <span className="text-rose-600 font-medium">{errorMsg}</span>}
        </div>
      </div>
    </div>
  );
}
