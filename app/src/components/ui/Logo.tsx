export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`${size === 'lg' ? 'h-12 w-12 rounded-2xl text-xl' : 'h-10 w-10 rounded-xl text-lg'} grid place-items-center bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-500 font-black text-white shadow-lift`}
      >
        ₹
      </div>
      <div>
        <p className={`${size === 'lg' ? 'text-3xl' : 'text-xl'} font-extrabold tracking-tight text-white`}>
          Card
          <span className="bg-gradient-to-r from-indigo-300 to-emerald-300 bg-clip-text text-transparent">
            Pool
          </span>
        </p>
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
          Card offers · flat ₹5 · sandbox
        </p>
      </div>
    </div>
  );
}
