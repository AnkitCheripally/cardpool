import { useRef } from 'react';

export function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.padEnd(6, ' ').slice(0, 6).split('');
  function setDigit(i: number, ch: string) {
    const clean = ch.replace(/\D/g, '');
    if (!clean) {
      onChange((value.slice(0, i) + value.slice(i + 1)).slice(0, 6));
      return;
    }
    const next = (value.slice(0, i) + clean + value.slice(i + clean.length)).slice(0, 6);
    onChange(next);
    refs.current[Math.min(5, i + clean.length)]?.focus();
  }
  return (
    <div className="flex gap-2" role="group" aria-label="6-digit OTP">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="tnum h-14 w-11 rounded-2xl border border-white/12 bg-white/[0.05] text-center text-xl font-extrabold text-white outline-none transition focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-400/30 sm:w-12"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={d.trim()}
          aria-label={`OTP digit ${i + 1}`}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !(digits[i] ?? '').trim() && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            setDigit(0, e.clipboardData.getData('text'));
          }}
        />
      ))}
    </div>
  );
}
