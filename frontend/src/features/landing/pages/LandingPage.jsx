import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Coffee,
  MapPin,
  Mountain,
  Users,
  TrendingUp,
  ArrowRight,
  Calendar,
  Smile,
  Tag,
  Briefcase,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { Button } from '@/components/ui';
import HeroLiquidGlassBanner from '../components/HeroLiquidGlassBanner';
import SeccionNosotros from '../components/SeccionNosotros';
import { FincaMapa } from '@/components/data-display';
import { animate, stagger } from 'animejs';

// ============================================
// Diapositivas Oficiales del Hero Carousel
// ============================================
const HERO_SLIDES = [
  { id: 1, image: "/images/pagina-web/carousel/bg_front_page_one.png", titleLine1: "Conectamos con el origen.", titleHighlight: "Encuentra los mejores cafés de Colombia", description: "Conectamos pequeños productores colombianos de café verde de especialidad con compradores internacionales. Reunimos ofertas de café, consolidamos lotes y coordinamos la logística hacia destinos planificados para facilitar negociaciones y entregas internacionales", primaryBtn: { text: "Ofrecer mi café", to: "/register" }, secondaryBtn: { text: "Explorar cafés", to: "/destinos" } },
  { id: 2, image: "/images/pagina-web/carousel/bg_front_page_two.png", titleLine1: "Nuestra propuesta de valor", titleHighlight: "Pequeños lotes. Grandes conexiones.", description: "Hacemos que la comercialización internacional de pequeños lotes de café sea más accesible y eficiente. Sabemos que pequeños caficultores colombianos producen cafés extraordinarios, pero enfrentan barreras para llegar a compradores internacionales. Al mismo tiempo, compradores interesados en estos cafés encuentran dificultades para adquirir volúmenes pequeños debido a los costos logísticos y la complejidad del comercio exterior. En CONEXCOFFEE acercamos ambas partes y organizamos operaciones comerciales mediante la consolidación de lotes y la coordinación logística hacia destinos específicos. Así, buscamos reducir barreras, aprovechar mejor los costos de transporte y facilitar negocios que individualmente resultan difíciles de concretar.", primaryBtn: { text: "Descubre nuestro modelo", to: "/nosotros" }, secondaryBtn: { text: "Explorar destinos", to: "/destinos" } },
  { id: 3, image: "/images/pagina-web/carousel/bg_front_page_three.jpg", titleLine1: "Destinos comerciales", titleHighlight: "Conectamos orígenes con destinos.", description: "En CONEXCOFFEE desarrollamos operaciones hacia destinos internacionales planificados, reuniendo ofertas de café y coordinando envíos consolidados según la demanda y las condiciones comerciales y logísticas. Este modelo nos permite concentrar esfuerzos en mercados específicos, organizar oportunidades periódicas y ampliar gradualmente nuestras rutas de comercialización. Descubre los destinos disponibles y las próximas oportunidades para comprar café colombiano de especialidad.", primaryBtn: { text: "Explorar destinos", to: "/destinos" }, secondaryBtn: { text: "Ofrecer mi café", to: "/agregar-producto" } },
];

const FINCAS_MAPA = [
  { id: 1, nombre: 'Finca La Esperanza', region: 'Huila', lat: 1.8537, lng: -76.0507, altitud: '1,820 msnm', variedad: 'Geisha' },
  { id: 2, nombre: 'Hacienda El Paraíso', region: 'Nariño', lat: 1.2136, lng: -77.2811, altitud: '2,050 msnm', variedad: 'Bourbon Rosado' },
  { id: 3, nombre: 'Finca San Alberto', region: 'Quindío (Eje Cafetero)', lat: 4.535, lng: -75.675, altitud: '1,650 msnm', variedad: 'Castillo' },
  { id: 4, nombre: 'Finca Los Pinos', region: 'Antioquia', lat: 6.2442, lng: -75.5812, altitud: '1,780 msnm', variedad: 'Caturra' },
  { id: 5, nombre: 'Finca Cumbre Nevada', region: 'Sierra Nevada', lat: 10.865, lng: -73.93, altitud: '1,550 msnm', variedad: 'Típica Orgánica' },
  { id: 6, nombre: 'Finca Vista Hermosa', region: 'Tolima', lat: 4.4389, lng: -75.2322, altitud: '1,900 msnm', variedad: 'Tabi' },
];

const ALIADOS = [
  { id: 1, nombre: 'Buxtar', logo: '/images/pagina-web/sponsors/logo_buxtar.png' },
  { id: 2, nombre: 'Cámara de Comercio', logo: '/images/pagina-web/sponsors/logo_camara.png' },
  { id: 3, nombre: 'Innprocafe', logo: '/images/pagina-web/sponsors/logo_innprocafe.png' },
  { id: 4, nombre: 'iNNpulsa Colombia', logo: '/images/pagina-web/sponsors/logo_innpulsa.png' },
  { id: 5, nombre: 'ProColombia', logo: '/images/pagina-web/sponsors/logo_procolombia.png' },
  { id: 6, nombre: 'Tecnicafé', logo: '/images/pagina-web/sponsors/logo_tecnicafe.png' },
];

export default function LandingPage() {
  const [activeFinca, setActiveFinca] = useState(FINCAS_MAPA[0]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Referencias para efectos con anime.js
  const metricsRef = useRef(null);
  const modeloRef = useRef(null);
  const fincasRef = useRef(null);
  const fincaDetailRef = useRef(null);
  const equipoRef = useRef(null);
  const aliadosRef = useRef(null);

  const numClientesRef = useRef(null);
  const numOfertasRef = useRef(null);
  const numCaficultoresRef = useRef(null);
  const numEmpleadosRef = useRef(null);

  // Cambio automático de diapositiva cada 6 segundos
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPaused]);

  // ====================================================
  // Efectos Anime.js: 4. Cinta de Métricas con Conteo
  // ====================================================
  useEffect(() => {
    const el = metricsRef.current;
    if (!el) return;

    let hasAnimated = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;

          animate(el.querySelectorAll('.anime-metric-item'), {
            opacity: [0, 1],
            translateY: [30, 0],
            delay: stagger(120),
            duration: 750,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-metric-icon'), {
            scale: [0.5, 1],
            rotate: [-15, 0],
            delay: stagger(120, { start: 100 }),
            duration: 650,
            ease: 'outBack',
          });

          // Conteo numérico dinámico
          const c1 = { val: 0 };
          animate(c1, {
            val: 2850,
            duration: 1600,
            ease: 'outExpo',
            onUpdate: () => {
              if (numClientesRef.current) {
                numClientesRef.current.textContent = `+${Math.round(c1.val).toLocaleString()}`;
              }
            },
          });

          const c2 = { val: 0 };
          animate(c2, {
            val: 420,
            duration: 1400,
            ease: 'outExpo',
            onUpdate: () => {
              if (numOfertasRef.current) {
                numOfertasRef.current.textContent = `+${Math.round(c2.val).toLocaleString()}`;
              }
            },
          });

          const c3 = { val: 0 };
          animate(c3, {
            val: 1450,
            duration: 1500,
            ease: 'outExpo',
            onUpdate: () => {
              if (numCaficultoresRef.current) {
                numCaficultoresRef.current.textContent = `+${Math.round(c3.val).toLocaleString()}`;
              }
            },
          });

          const c4 = { val: 0 };
          animate(c4, {
            val: 95,
            duration: 1200,
            ease: 'outExpo',
            onUpdate: () => {
              if (numEmpleadosRef.current) {
                numEmpleadosRef.current.textContent = `+${Math.round(c4.val).toLocaleString()}`;
              }
            },
          });
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ====================================================
  // Efectos Anime.js: 5. Unimos pequeños lotes para crear grandes oportunidades. (3 Tarjetas)
  // ====================================================
  useEffect(() => {
    const el = modeloRef.current;
    if (!el) return;

    let hasAnimated = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;

          animate(el.querySelectorAll('.anime-modelo-header'), {
            opacity: [0, 1],
            translateY: [25, 0],
            duration: 700,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-modelo-card'), {
            opacity: [0, 1],
            translateY: [40, 0],
            delay: stagger(150),
            duration: 800,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-modelo-icon'), {
            scale: [0.6, 1],
            rotate: [-12, 0],
            delay: stagger(150, { start: 100 }),
            duration: 650,
            ease: 'outBack',
          });
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ====================================================
  // Efectos Anime.js: 6. Nuestras Fincas
  // ====================================================
  useEffect(() => {
    const el = fincasRef.current;
    if (!el) return;

    let hasAnimated = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;

          animate(el.querySelectorAll('.anime-fincas-header'), {
            opacity: [0, 1],
            translateY: [25, 0],
            duration: 700,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-map-container'), {
            opacity: [0, 1],
            translateX: [-30, 0],
            duration: 800,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-finca-detail'), {
            opacity: [0, 1],
            translateX: [30, 0],
            duration: 800,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-map-pin'), {
            scale: [0, 1],
            delay: stagger(80, { start: 200 }),
            duration: 600,
            ease: 'outBack',
          });
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Transición suave al cambiar la finca activa
  useEffect(() => {
    if (fincaDetailRef.current) {
      animate(fincaDetailRef.current, {
        opacity: [0.4, 1],
        translateY: [8, 0],
        duration: 320,
        ease: 'outQuad',
      });
    }
  }, [activeFinca]);

  // ====================================================
  // Efectos Anime.js: 7. ¿Quiénes somos?
  // ====================================================
  useEffect(() => {
    const el = equipoRef.current;
    if (!el) return;

    let hasAnimated = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;

          animate(el.querySelectorAll('.anime-equipo-text'), {
            opacity: [0, 1],
            translateX: [-30, 0],
            duration: 800,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-equipo-stat'), {
            opacity: [0, 1],
            scale: [0.9, 1],
            delay: stagger(140, { start: 200 }),
            duration: 650,
            ease: 'outBack',
          });

          animate(el.querySelectorAll('.anime-equipo-card'), {
            opacity: [0, 1],
            scale: [0.93, 1],
            translateY: [30, 0],
            duration: 850,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-equipo-icon'), {
            scale: [0.6, 1],
            rotate: [-15, 0],
            duration: 650,
            delay: 250,
            ease: 'outBack',
          });
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ====================================================
  // Efectos Anime.js: 8. Aliados Estratégicos
  // ====================================================
  useEffect(() => {
    const el = aliadosRef.current;
    if (!el) return;

    let hasAnimated = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;

          animate(el.querySelectorAll('.anime-aliados-header'), {
            opacity: [0, 1],
            translateY: [20, 0],
            duration: 650,
            ease: 'outExpo',
          });

          animate(el.querySelectorAll('.anime-aliados-track'), {
            opacity: [0, 1],
            duration: 800,
            ease: 'outQuad',
          });
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleModeloHover = (cardEl, isHover) => {
    if (!cardEl) return;
    animate(cardEl, {
      translateY: isHover ? -6 : 0,
      duration: 250,
      ease: 'outQuad',
    });
    const arrow = cardEl.querySelector('.anime-arrow-icon');
    if (arrow) {
      animate(arrow, {
        translateX: isHover ? 4 : 0,
        duration: 200,
        ease: 'outQuad',
      });
    }
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const current = HERO_SLIDES[currentSlide];

  return (
    <div className="selection:bg-primary-100 selection:text-primary-800">
      {/* ============================================
          1. Hero Section con Carrusel (#hero)
          ============================================ */}
      <section
        id="hero"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative min-h-[500px] sm:min-h-[540px] lg:min-h-[580px] lg:h-[calc(100vh-10px)] lg:max-h-[700px] flex flex-col justify-center pt-24 sm:pt-26 pb-[120px] sm:pb-[130px] px-4 sm:px-6 lg:px-8 bg-black overflow-hidden select-none"
      >
        {/* Imágenes de Fondo con transición fluida */}
        {HERO_SLIDES.map((slide, idx) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${idx === currentSlide ? 'opacity-100 z-0 scale-100' : 'opacity-0 -z-10 scale-105 pointer-events-none'
              }`}
            style={{ transitionProperty: 'opacity, transform' }}
          >
            <img
              src={slide.image}
              alt={slide.titleHighlight}
              className="w-full h-full object-cover object-center select-none"
              loading={idx === 0 ? 'eager' : 'lazy'}
            />
            {/* Capa de oscurecimiento con gradiente */}
            <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/75 to-black/35 sm:to-black/30" />
            <div className="absolute inset-0 bg-black/25" />
          </div>
        ))}

        {/* Contenido del Slide Activo (Alineación Izquierda) */}
        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
          <div key={current.id} className="animate-fadeIn max-w-3xl text-left">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight mb-3 sm:mb-4 leading-snug uppercase text-left">
              {current.titleLine1}{' '}
              {current.titleLine2 && <span className="hidden sm:inline">{current.titleLine2} </span>}
              <span className="text-brand-orange block sm:inline">{current.titleHighlight}</span>
            </h1>

            <p className="text-sm sm:text-base text-surface-200 mb-6 sm:mb-8 leading-relaxed max-w-2xl text-left font-normal">
              {current.description}
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 justify-start">
              <Link to={current.primaryBtn.to} className="w-full sm:w-auto">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto px-6 py-3.5 bg-brand-orange hover:bg-brand-terracota text-white font-bold tracking-wide shadow-lg hover:shadow-xl transition-all uppercase text-xs sm:text-sm"
                >
                  {current.primaryBtn.text}
                </Button>
              </Link>

              {current.secondaryBtn && (
                <Link to={current.secondaryBtn.to} className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto px-6 py-3.5 border-white/60 text-white hover:bg-white hover:text-surface-900 font-bold tracking-wide backdrop-blur-xs transition-all uppercase text-xs sm:text-sm"
                  >
                    {current.secondaryBtn.text}
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Flechas de Navegación del Carrusel */}
        <div className="absolute inset-y-0 left-2 sm:left-4 z-20 flex items-center">
          <button
            onClick={prevSlide}
            aria-label="Diapositiva anterior"
            className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/40 hover:bg-brand-orange/80 text-white border border-white/20 flex items-center justify-center backdrop-blur-xs transition-all cursor-pointer group shadow-lg"
          >
            <ChevronLeft className="h-5 w-5 group-hover:scale-110 transition-transform" />
          </button>
        </div>
        <div className="absolute inset-y-0 right-2 sm:right-4 z-20 flex items-center">
          <button
            onClick={nextSlide}
            aria-label="Siguiente diapositiva"
            className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/40 hover:bg-brand-orange/80 text-white border border-white/20 flex items-center justify-center backdrop-blur-xs transition-all cursor-pointer group shadow-lg"
          >
            <ChevronRight className="h-5 w-5 group-hover:scale-110 transition-transform" />
          </button>
        </div>

        {/* Indicadores de Paginación */}
        <div className="absolute bottom-6 left-0 right-0 z-20 flex justify-center gap-2">
          {HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              onClick={() => setCurrentSlide(idx)}
              aria-label={`Ir a la diapositiva ${idx + 1}`}
              className={`h-2 sm:h-2.5 rounded-full transition-all duration-300 cursor-pointer ${idx === currentSlide
                ? 'w-7 sm:w-8 bg-brand-orange'
                : 'w-2 sm:w-2.5 bg-white/40 hover:bg-white/70'
                }`}
            />
          ))}
        </div>

        {/* Banner de Cristal Líquido Integrado en la Base del Hero */}
        <HeroLiquidGlassBanner
          onPause={() => setIsPaused(true)}
          onResume={() => setIsPaused(false)}
          currentSlide={currentSlide}
        />
      </section>

      {/* ============================================
          2. Cinta: Conoce Nuestros Destinos
          ============================================ */}
      <section
        id="destinos"
        className="relative py-7 sm:py-8 px-4 sm:px-6 lg:px-8 overflow-hidden shadow-md border-y border-brand-terracota bg-cover bg-center"
        style={{
          backgroundImage: "url('/images/pagina-web/background-cafe-conexcoffee-two.png')",
          backgroundColor: '#F25433',
        }}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white uppercase tracking-wider text-center sm:text-left drop-shadow-sm">
            Conectamos orígenes con destinos.
          </h2>
          <Link to="/destinos" className="shrink-0">
            <button
              type="button"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-white text-brand-terracota hover:bg-surface-50 font-black text-xs sm:text-sm uppercase tracking-wider rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer group"
            >
              <span>Explorar destinos</span>
              <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform text-brand-orange" />
            </button>
          </Link>
        </div>
      </section>

      {/* ============================================
          3. Sección Nosotros: ¿Por qué elegirnos? (Animada con Anime.js)
          ============================================ */}
      <SeccionNosotros />

      {/* ============================================
          4. Cinta de Métricas: Clientes Satisfechos, Ofertas, Caficultores, Empleados
          ============================================ */}
      <section ref={metricsRef} className="py-12 bg-black text-white border-y border-brand-terracota shadow-inner select-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center divide-y md:divide-y-0 md:divide-x divide-surface-800">
            <div className="anime-metric-item opacity-0 pt-4 md:pt-0 px-4 will-change-transform">
              <div className="anime-metric-icon w-10 h-10 rounded-xl bg-surface-900 border border-surface-800 flex items-center justify-center mx-auto mb-3 text-brand-orange will-change-transform">
                <Smile className="h-5 w-5" />
              </div>
              <p ref={numClientesRef} className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">+2,850</p>
              <p className="text-xs sm:text-sm font-medium text-surface-400 mt-1 uppercase tracking-wider">
                Clientes Satisfechos
              </p>
            </div>

            <div className="anime-metric-item opacity-0 pt-4 md:pt-0 px-4 will-change-transform">
              <div className="anime-metric-icon w-10 h-10 rounded-xl bg-surface-900 border border-surface-800 flex items-center justify-center mx-auto mb-3 text-brand-orange will-change-transform">
                <Tag className="h-5 w-5" />
              </div>
              <p ref={numOfertasRef} className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">+420</p>
              <p className="text-xs sm:text-sm font-medium text-surface-400 mt-1 uppercase tracking-wider">
                Ofertas de Lotes Activas
              </p>
            </div>

            <div className="anime-metric-item opacity-0 pt-4 md:pt-0 px-4 will-change-transform">
              <div className="anime-metric-icon w-10 h-10 rounded-xl bg-surface-900 border border-surface-800 flex items-center justify-center mx-auto mb-3 text-brand-orange will-change-transform">
                <Coffee className="h-5 w-5" />
              </div>
              <p ref={numCaficultoresRef} className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">+1,450</p>
              <p className="text-xs sm:text-sm font-medium text-surface-400 mt-1 uppercase tracking-wider">
                Caficultores Vinculados
              </p>
            </div>

            <div className="anime-metric-item opacity-0 pt-4 md:pt-0 px-4 will-change-transform">
              <div className="anime-metric-icon w-10 h-10 rounded-xl bg-surface-900 border border-surface-800 flex items-center justify-center mx-auto mb-3 text-brand-orange will-change-transform">
                <Briefcase className="h-5 w-5" />
              </div>
              <p ref={numEmpleadosRef} className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">+95</p>
              <p className="text-xs sm:text-sm font-medium text-surface-400 mt-1 uppercase tracking-wider">
                Empleados y Especialistas
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================
          5. Sección: Unimos pequeños lotes para crear grandes oportunidades. (3 tarjetas)
          ============================================ */}
      <section ref={modeloRef} className="py-24 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="anime-modelo-header opacity-0 text-center max-w-3xl mx-auto mb-16 will-change-transform">
            <div className="inline-flex items-center gap-2 text-primary-700 font-bold text-xs uppercase tracking-wider mb-2">
              <TrendingUp className="h-4 w-4" />
              <span>Nuestro modelo de comercialización</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-surface-900 tracking-tight mb-4">
              Unimos pequeños lotes para crear grandes oportunidades.
            </h2>
            <p className="text-surface-600 text-base sm:text-lg">
              Consolidamos ofertas. Optimizamos recursos. Conectamos destinos. Una compra individual de café en pequeños volúmenes puede resultar costosa cuando requiere asumir por separado los gastos de preparación, transporte y comercio internacional. En CONEXCOFFEE organizamos ofertas de diferentes productores hacia destinos comerciales comunes, facilitando la consolidación de carga y una mejor distribución de determinados costos logísticos. Nuestro objetivo es que el volumen deje de ser una barrera tan importante para acceder a cafés diferenciados y construir relaciones comerciales sostenibles.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div
              onMouseEnter={(e) => handleModeloHover(e.currentTarget, true)}
              onMouseLeave={(e) => handleModeloHover(e.currentTarget, false)}
              className="anime-modelo-card opacity-0 bg-surface-50 border border-surface-200 rounded-xl overflow-hidden hover:border-brand-orange hover:shadow-lg transition-colors flex flex-col justify-between will-change-transform"
            >
              <div>
                <div className="h-48 bg-brand-terracota flex flex-col items-center justify-center p-6 text-white text-center relative">
                  <div className="anime-modelo-icon w-14 h-14 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center mb-3 will-change-transform">
                    <Mountain className="h-7 w-7 text-white" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/90">
                    Eslabón de Origen
                  </span>
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-surface-900 mb-3">
                    Para pequeños productores
                  </h3>
                  <p className="text-sm text-surface-600 leading-relaxed">
                    Tu café tiene calidad. Nosotros te ayudamos a conectarlo con nuevos mercados. No necesitas convertirte en exportador para explorar oportunidades internacionales. A través de CONEXCOFFEE puedes dar a conocer tu café, destacar su origen y atributos de calidad y acceder a compradores interesados. Nuestro modelo contempla la coordinación de servicios de comercialización y exportación para facilitar tu participación en operaciones internacionales.
                  </p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <Link
                  to="/register"
                  className="text-xs font-bold text-brand-terracota hover:text-primary-800 inline-flex items-center gap-1"
                >
                  <span>Quiero ofrecer mi café</span>
                  <span className="anime-arrow-icon inline-block will-change-transform">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
            </div>

            <div
              onMouseEnter={(e) => handleModeloHover(e.currentTarget, true)}
              onMouseLeave={(e) => handleModeloHover(e.currentTarget, false)}
              className="anime-modelo-card opacity-0 bg-surface-50 border-2 border-brand-orange rounded-xl overflow-hidden hover:shadow-xl transition-shadow flex flex-col justify-between relative shadow-md will-change-transform"
            >
              <div className="absolute top-3 right-3 bg-brand-orange text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                Núcleo Digital
              </div>
              <div>
                <div className="h-48 bg-black flex flex-col items-center justify-center p-6 text-white text-center relative border-b border-brand-orange">
                  <div className="anime-modelo-icon w-14 h-14 rounded-xl bg-brand-orange/20 backdrop-blur-xs flex items-center justify-center mb-3 will-change-transform">
                    <Calendar className="h-7 w-7 text-brand-orange" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-orange">
                    Gestión & Trazabilidad
                  </span>
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-surface-900 mb-3">
                    Conectamos a quienes producen calidad con quienes la buscan.
                  </h3>
                  <p className="text-sm text-surface-600 leading-relaxed">
                    Conectamos pequeños productores colombianos de café verde de especialidad con compradores internacionales. Reunimos ofertas de café, consolidamos lotes y coordinamos la logística hacia destinos planificados para facilitar negociaciones y entregas internacionales
                  </p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <Link
                  to="/destinos"
                  className="text-xs font-bold text-brand-terracota hover:text-primary-800 inline-flex items-center gap-1"
                >
                  <span>Conoce cómo funciona</span>
                  <span className="anime-arrow-icon inline-block will-change-transform">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
            </div>

            <div
              onMouseEnter={(e) => handleModeloHover(e.currentTarget, true)}
              onMouseLeave={(e) => handleModeloHover(e.currentTarget, false)}
              className="anime-modelo-card opacity-0 bg-surface-50 border border-surface-200 rounded-xl overflow-hidden hover:border-brand-orange hover:shadow-lg transition-colors flex flex-col justify-between will-change-transform"
            >
              <div>
                <div className="h-48 bg-surface-900 flex flex-col items-center justify-center p-6 text-white text-center relative border-b border-surface-700">
                  <div className="anime-modelo-icon w-14 h-14 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center mb-3 will-change-transform">
                    <Coffee className="h-7 w-7 text-brand-orange" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-surface-300">
                    Destino & Experiencia
                  </span>
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-surface-900 mb-3">
                    Para compradores internacionales
                  </h3>
                  <p className="text-sm text-surface-600 leading-relaxed">
                    Encuentra cafés extraordinarios sin complicar tu operación. Descubre cafés colombianos de especialidad, conoce a sus productores y selecciona los perfiles que mejor se adaptan a tus necesidades. CONEXCOFFEE facilita la coordinación comercial, la consolidación de lotes y las soluciones logísticas disponibles para cada destino, incluyendo alternativas de gestión de importación y entrega mediante operadores habilitados.
                  </p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <Link
                  to="/register"
                  className="text-xs font-bold text-primary-700 hover:text-primary-800 inline-flex items-center gap-1"
                >
                  <span>Quiero comprar café</span>
                  <span className="anime-arrow-icon inline-block will-change-transform">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================
          6. Sección: Nuestras Fincas (Mapa con puntos)
          ============================================ */}
      <section ref={fincasRef} className="py-24 px-4 sm:px-6 lg:px-8 bg-surface-100/70 border-y border-surface-200">
        <div className="max-w-7xl mx-auto">
          <div className="anime-fincas-header opacity-0 text-center max-w-3xl mx-auto mb-16 will-change-transform">
            <div className="inline-flex items-center gap-2 text-primary-700 font-bold text-xs uppercase tracking-wider mb-2">
              <MapPin className="h-4 w-4" />
              <span>Explora nuestros cafés</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-surface-900 tracking-tight mb-4">
              Cafés con identidad de origen, calidad y carácter.
            </h2>
            <p className="text-surface-600 text-base sm:text-lg">
              Descubre ofertas de café verde de especialidad de pequeños productores colombianos. Explora sus regiones de origen, variedades, procesos, perfiles de taza y disponibilidad para encontrar cafés que respondan a tus necesidades. Conoce la historia de cada productor y consulta las oportunidades comerciales vinculadas a nuestros destinos planificados.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
            <div className="anime-map-container opacity-0 lg:col-span-2 bg-black rounded-xl p-6 sm:p-10 text-white relative overflow-hidden shadow-xl min-h-[440px] flex items-center justify-center border border-surface-800 will-change-transform">

              <div className="w-full max-w-2xl space-y-4">
                <FincaMapa lat={activeFinca.lat} lng={activeFinca.lng} nombre={activeFinca.nombre} zoom={11} className="h-72 sm:h-80 border-2 border-brand-terracota" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FINCAS_MAPA.map((finca) => (
                    <button key={finca.id} type="button" onClick={() => setActiveFinca(finca)} className={`anime-map-pin text-left rounded-lg px-3 py-2 text-xs transition-colors ${activeFinca.id === finca.id ? 'bg-primary-600 text-white' : 'bg-surface-800 text-surface-100 hover:bg-surface-700'}`}>
                      <span className="font-bold block">{finca.nombre}</span><span className="opacity-80">{finca.region}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              ref={fincaDetailRef}
              className="anime-finca-detail opacity-0 bg-white p-8 rounded-xl border border-surface-200 shadow-md will-change-transform"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-primary-100 text-primary-800 mb-4">
                <MapPin className="h-3.5 w-3.5" />
                <span>{activeFinca.region}</span>
              </div>
              <h3 className="text-2xl font-bold text-surface-900 mb-2">{activeFinca.nombre}</h3>
              <p className="text-sm text-surface-600 mb-6 leading-relaxed">
                Conoce al productor, su finca y la historia de su café. Accede a información disponible sobre el origen, los procesos y el recorrido de cada lote, fortaleciendo la transparencia comercial.
              </p>

              <div className="space-y-3 text-xs text-surface-600 border-t border-surface-100 pt-4 mb-6">
                <div className="flex justify-between items-center">
                  <span className="text-surface-400">Altitud:</span>
                  <span className="font-bold text-surface-800">{activeFinca.altitud}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-surface-400">Variedad principal:</span>
                  <span className="font-bold text-surface-800">{activeFinca.variedad}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-surface-400">Estado de cosecha:</span>
                  <span className="font-bold text-brand-terracota">En recolección óptima</span>
                </div>
              </div>

              <Link to="/destinos">
                <Button variant="primary" size="sm" className="w-full justify-center">
                  Explorar Lotes de esta Zona
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================
          7. Sección: "Nacimos en el origen para conectar nuevos mercados." + Imagen
          ============================================ */}
      <section ref={equipoRef} className="py-24 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="anime-equipo-text opacity-0 will-change-transform">
              <div className="inline-flex items-center gap-2 text-primary-700 font-bold text-xs uppercase tracking-wider mb-3">
                <Users className="h-4 w-4" />
                <span>¿Quiénes somos?</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-surface-900 tracking-tight mb-6">
                Nacimos en el origen para conectar nuevos mercados.
              </h2>
              <p className="text-surface-600 text-base sm:text-lg leading-relaxed mb-6">
                CONEXCOFFEE es una plataforma colombiana de comercialización de café verde de especialidad, creada para acercar a pequeños productores y compradores internacionales mediante soluciones comerciales, tecnológicas y logísticas.
              </p>
              <p className="text-surface-600 text-sm sm:text-base leading-relaxed mb-8">
                Reconocemos que muchos productores cuentan con cafés de gran calidad, pero no disponen de la estructura, el conocimiento o el volumen necesarios para exportar individualmente. También sabemos que los compradores internacionales necesitan alternativas para acceder a estos cafés sin asumir toda la complejidad de operaciones pequeñas y dispersas. Por eso, desarrollamos un modelo que combina visibilidad comercial, información de calidad, trazabilidad digital, consolidación de lotes y coordinación de servicios de comercio internacional. CONEXCOFFEE es resultado de la alianza estratégica entre INNPROCAFÉ S.A.S., empresa caucana con experiencia en producción y exportación de café, y BUXTAR CORP S.A.S., especializada en soluciones tecnológicas para el sector agropecuario. Creemos que cada café representa el trabajo de productores, familias y territorios que merecen acceder a nuevas oportunidades. Trabajamos para que el origen, la calidad y la eficiencia logística se conviertan en conexiones comerciales de valor para productores y compradores.
              </p>

              <div className="flex flex-wrap gap-4">
                <div className="anime-equipo-stat opacity-0 p-4 bg-surface-50 rounded-xl border border-surface-200 will-change-transform">
                  <p className="text-xl font-bold text-brand-terracota">100%</p>
                  <p className="text-xs text-surface-500 font-medium">Asistencia Personalizada</p>
                </div>
                <div className="anime-equipo-stat opacity-0 p-4 bg-surface-50 rounded-xl border border-surface-200 will-change-transform">
                  <p className="text-xl font-bold text-brand-terracota">Q-Graders</p>
                  <p className="text-xs text-surface-500 font-medium">Catación Certificada</p>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="anime-equipo-card opacity-0 rounded-xl overflow-hidden shadow-2xl border-4 border-white bg-black p-8 sm:p-12 text-white min-h-[380px] flex flex-col justify-end relative will-change-transform">
                <div className="relative z-10">
                  <div className="anime-equipo-icon w-12 h-12 rounded-xl bg-brand-terracota flex items-center justify-center mb-4 text-white will-change-transform">
                    <Users className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-primary-300">
                    Equipo en Campo & Laboratorio
                  </span>
                  <h3 className="text-2xl font-bold text-white mt-1 mb-2">
                    Del origen al destino, hacemos posibles nuevas oportunidades.
                  </h3>
                  <p className="text-xs sm:text-sm text-surface-300 leading-relaxed max-w-md">
                    Integramos conexión comercial, conocimiento del productor, información de calidad, trazabilidad y logística consolidada para facilitar el acceso al café colombiano de especialidad.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================
          8. Sección: Nuestros Aliados (Cinta / Carrusel de logos)
          ============================================ */}
      <section ref={aliadosRef} className="py-16 bg-surface-50 border-y border-surface-200 overflow-hidden">
        <div className="anime-aliados-header opacity-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8 text-center will-change-transform">
          <h3 className="text-xs font-bold text-surface-500 uppercase tracking-widest">
            Nuestros Aliados Estratégicos
          </h3>
        </div>

        {/* Carrusel Continuo Infinito (Marquee) */}
        <div className="anime-aliados-track opacity-0 relative w-full overflow-hidden will-change-transform">
          <div className="animate-marquee flex items-center gap-6 sm:gap-8 py-2">
            {[...ALIADOS, ...ALIADOS].map((aliado, idx) => (
              <div
                key={`${aliado.id}-${idx}`}
                className="bg-white border border-surface-200/80 rounded-xl px-8 py-4 flex items-center justify-center min-w-[200px] h-[95px] shadow-xs hover:border-brand-orange hover:shadow-md transition-all duration-300 group select-none shrink-0"
                title={aliado.nombre}
              >
                <img
                  src={aliado.logo}
                  alt={aliado.nombre}
                  className="max-h-12 w-auto object-contain transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
