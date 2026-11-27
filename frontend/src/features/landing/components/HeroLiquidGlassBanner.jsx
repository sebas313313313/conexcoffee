// HeroLiquidGlassBanner — Cinta Liquid Glass con efecto de agua
// Se posiciona en la parte inferior del Hero, sin dots.
// Efecto: ondas de luz refractada sobre superficie líquida al cambiar de slide.

import { useEffect, useId, useRef, useState } from 'react';
import { beneficiosConexcoffee } from '../data/beneficios';
import { Sprout, FlaskConical, MapPin, Handshake, Globe, ShieldCheck } from 'lucide-react';

const ICONS = [Sprout, MapPin, FlaskConical, Handshake, Globe, ShieldCheck];

// ============================================
// HeroLiquidGlassBanner
// Props:
//   - currentSlide : Índice del slide activo (dispara el efecto agua)
// ============================================
export default function HeroLiquidGlassBanner({ currentSlide, onPause, onResume }) {
  const tooltipId = useId();
  const [active, setActive] = useState(null);
  const [waterKey, setWaterKey] = useState(0);
  const prevSlideRef = useRef(currentSlide);

  // Re-montar capa de agua en cada cambio de slide
  useEffect(() => {
    if (prevSlideRef.current !== currentSlide) {
      prevSlideRef.current = currentSlide;
      setWaterKey((k) => k + 1);
    }
  }, [currentSlide]);

  return (
    <div className="relative z-20 w-full lg:absolute lg:bottom-0 lg:left-0 lg:right-0 lg:px-8 lg:pb-4"
      onFocusCapture={onPause}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onResume?.(); }}>
      <div className="max-w-7xl mx-auto">

        {/* ── Panel Liquid Glass ── */}
        <div
          className="relative rounded-2xl border border-white/[0.18] shadow-[0_8px_40px_rgba(0,0,0,0.55)]"
          style={{
            background: 'rgba(255,255,255,0.055)',
            backdropFilter: 'blur(22px)',
            WebkitBackdropFilter: 'blur(22px)',
          }}
        >
          {/* Brillo especular fijo superior */}
          <div
            className="absolute inset-x-0 top-0 pointer-events-none rounded-t-2xl"
            style={{
              height: '48%',
              background: 'linear-gradient(to bottom, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.03) 60%, transparent 100%)',
            }}
          />

          {/* ── Capa de agua (se remonta con waterKey) ── */}
          <div
            key={waterKey}
            className="water-layer absolute inset-0 pointer-events-none rounded-2xl overflow-hidden"
            aria-hidden="true"
          >
            {/* Onda 1 — banda de luz ancha barriendo de izquierda a derecha */}
            <div className="water-wave water-wave--1" />
            {/* Onda 2 — banda más estrecha, ángulo y timing distintos */}
            <div className="water-wave water-wave--2" />
            {/* Onda 3 — destello suave central */}
            <div className="water-wave water-wave--3" />
          </div>

          {/* Grid de características */}
          <div className="relative z-10 grid grid-cols-2 gap-2 p-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {beneficiosConexcoffee.map((item, idx) => {
              const Icon = ICONS[idx];
              const placement = `${idx % 2 === 0 ? 'left-0' : 'right-0'} ${idx % 3 === 0 ? 'sm:left-0 sm:right-auto sm:translate-x-0' : idx % 3 === 2 ? 'sm:right-0 sm:left-auto sm:translate-x-0' : 'sm:left-1/2 sm:right-auto sm:-translate-x-1/2'}`;
              return (
                <div
                  key={item.title}
                  className="group relative flex"
                  onMouseEnter={() => setActive(idx)}
                  onMouseLeave={() => setActive(null)}
                >
                  <button type="button" aria-describedby={active === idx ? `${tooltipId}-${idx}` : undefined}
                    aria-expanded={active === idx}
                    onFocus={() => setActive(idx)} onBlur={() => setActive(null)}
                    onClick={() => setActive(idx)}
                    onKeyDown={(event) => { if (event.key === 'Escape') { setActive(null); event.stopPropagation(); } }}
                    className="flex min-h-20 w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-left transition-colors hover:border-brand-orange/45 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange cursor-pointer lg:min-h-16 lg:px-2 lg:py-2">
                  <div className="shrink-0 w-7 h-7 rounded-lg bg-white/[0.07] border border-white/[0.11] flex items-center justify-center text-brand-orange group-hover:bg-brand-orange group-hover:text-white transition-colors duration-300 shadow-inner">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="min-w-0 text-xs font-semibold leading-snug text-white/90 transition-colors group-hover:text-white lg:text-[11px]">
                    {item.title}
                  </span>
                  </button>
                  {active === idx && <div className={`absolute bottom-full z-50 w-[min(22rem,calc(100vw-4rem))] pb-3 ${placement} ${idx === 0 ? 'lg:left-0 lg:right-auto lg:translate-x-0' : idx === 5 ? 'lg:right-0 lg:left-auto lg:translate-x-0' : 'lg:left-1/2 lg:right-auto lg:-translate-x-1/2'}`}>
                    <div id={`${tooltipId}-${idx}`} role="tooltip" className="rounded-2xl border border-white/20 bg-surface-900/95 p-4 text-white shadow-xl backdrop-blur-xl">
                      <p className="mb-2 text-sm font-semibold text-brand-orange">{item.title}</p>
                      <p className="text-sm leading-relaxed text-surface-100">{item.desc}</p>
                    </div>
                    <div aria-hidden="true" className="mx-auto h-2 w-2 -translate-y-1 rotate-45 border-b border-r border-white/20 bg-surface-900" />
                  </div>}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
