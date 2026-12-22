import { BellframeMark } from '@bellframe/ui';
import { useEffect, useRef, useState, type CSSProperties, type SVGProps } from 'react';

const SPLASH_MS = 4200;
const EXIT_MS = 420;
const BLUE = ['#2b86ff', '#3d93ff', '#1f78f5'];
const ORANGE = ['#ffa933', '#ffb547'];

type ParticleKind = 'orb' | 'speck' | 'streak' | 'ray';
type Particle = { kind: ParticleKind; style: CSSProperties };

// How many of each, matching the mix in the reference art.
const MIX: [ParticleKind, number][] = [
  ['orb', 24],
  ['speck', 70],
  ['streak', 30],
  ['ray', 10],
];

// Fixed seed so the burst looks the same every time (and in tests).
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARTICLES: Particle[] = (() => {
  const random = seeded(6);
  const between = (min: number, max: number) => min + random() * (max - min);
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)] as T;
  return MIX.flatMap(([kind, count]) =>
    Array.from({ length: count }, () => {
      const orange = kind !== 'ray' && random() < (kind === 'orb' ? 0.3 : 0.35);
      // A few large orbs sit "out of focus", like bokeh in front of the camera.
      const bokeh = kind === 'orb' && !orange && random() < 0.3;
      const size =
        kind === 'orb'
          ? bokeh
            ? between(18, 28)
            : orange
              ? between(6, 10)
              : between(8, 16)
          : kind === 'speck'
            ? between(2, 4.5)
            : kind === 'streak'
              ? between(1.5, 2.5)
              : between(3, 5);
      const length =
        kind === 'orb'
          ? between(6, 20)
          : kind === 'streak'
            ? between(5, 14)
            : kind === 'ray'
              ? between(16, 30)
              : 0;
      return {
        kind,
        style: {
          '--angle': `${random() * 360}deg`,
          '--distance': `${between(kind === 'speck' ? 14 : 20, kind === 'ray' ? 46 : 52)}cqw`,
          '--size': `${size}px`,
          '--length': `${length}cqw`,
          '--color': orange ? pick(ORANGE) : pick(BLUE),
          '--blur': `${bokeh ? between(1.5, 3) : 0}px`,
          '--alpha': bokeh ? between(0.55, 0.8) : 1,
          '--duration': `${between(2.8, 5)}s`,
          '--delay': `${random() * 0.45}s`,
        } as CSSProperties,
      } satisfies Particle;
    }),
  );
})();

export function VersionSplash({
  reducedMotion = false,
  onDone,
}: {
  reducedMotion?: boolean;
  onDone: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    root.current?.focus();
    const leaveNow = () => setLeaving(true);
    const leave = window.setTimeout(leaveNow, SPLASH_MS);
    window.addEventListener('pointerdown', leaveNow);
    window.addEventListener('keydown', leaveNow);
    return () => {
      window.clearTimeout(leave);
      window.removeEventListener('pointerdown', leaveNow);
      window.removeEventListener('keydown', leaveNow);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return undefined;
    const finish = window.setTimeout(onDone, reducedMotion ? 0 : EXIT_MS);
    return () => window.clearTimeout(finish);
  }, [leaving, reducedMotion, onDone]);

  return (
    <div
      ref={root}
      className={`v6-splash${leaving ? ' v6-splash--leaving' : ''}`}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
      aria-label="Bellframe Version 0.1. A fresh update is here. Press any key to continue."
      tabIndex={-1}
    >
      <BellframeMark className="v6-splash__mark" />
      <div className="v6-splash__stage" aria-hidden="true">
        <div className="v6-splash__burst">
          {PARTICLES.map((particle, index) => (
            <span
              key={index}
              className={`v6-splash__particle v6-splash__particle--${particle.kind}`}
              style={particle.style}
            />
          ))}
        </div>
        <div className="v6-splash__reflection" />
        <BigV6 />
      </div>
      <h1 className="v6-splash__title">
        Version <span>0.1</span>
      </h1>
      <p className="v6-splash__tagline">A fresh update is here</p>
      <span className="v6-splash__bar" aria-hidden="true" />
    </div>
  );
}

// Side-face colors for the extrusion, back to front.
const DEPTH = ['#a9d6ff', '#94ccff', '#7fc1ff', '#6ab6ff', '#56aaff', '#459fff'];

/** SVG so the letters get real depth, inner edge light, halo, and a floor shadow. */
function BigV6() {
  const glyphs = (props: SVGProps<SVGTextElement>, key?: string) => (
    <text key={key} x="320" y="250" className="v6-splash__glyphs" {...props}>
      0.1
    </text>
  );
  return (
    <svg className="v6-splash__v6" viewBox="0 0 640 340" overflow="visible">
      <defs>
        <linearGradient id="v6-face" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#3f9dff" />
          <stop offset="0.38" stopColor="#1f7bff" />
          <stop offset="0.78" stopColor="#0f63f2" />
          <stop offset="1" stopColor="#2a8aff" />
        </linearGradient>
        <linearGradient id="v6-floor-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="v6-floor-mask" maskUnits="userSpaceOnUse" x="0" y="250" width="640" height="90">
          <rect x="0" y="250" width="640" height="90" fill="url(#v6-floor-fade)" />
        </mask>
        <filter id="v6-blur-floor" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="v6-blur-haze" x="-40%" y="-60%" width="180%" height="220%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id="v6-blur-halo" x="-30%" y="-40%" width="160%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="v6-blur-rim" x="-20%" y="-30%" width="140%" height="160%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <filter id="v6-face-fx" x="-10%" y="-10%" width="120%" height="120%">
          {/* Pillow edge: a light band just inside every edge. */}
          <feMorphology in="SourceAlpha" operator="erode" radius="2" result="inner" />
          <feGaussianBlur in="inner" stdDeviation="4" result="innerSoft" />
          <feComposite
            in="SourceAlpha"
            in2="innerSoft"
            operator="arithmetic"
            k2="1"
            k3="-1"
            result="edge"
          />
          <feFlood floodColor="#a8d8ff" floodOpacity="0.8" />
          <feComposite in2="edge" operator="in" result="edgeLight" />
          {/* Glossy highlight from a top-left light. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="bump" />
          <feSpecularLighting
            in="bump"
            surfaceScale="6"
            specularConstant="0.5"
            specularExponent="34"
            lightingColor="#ffffff"
            result="spec"
          >
            <feDistantLight azimuth="225" elevation="50" />
          </feSpecularLighting>
          <feComposite in="spec" in2="SourceAlpha" operator="in" result="gloss" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="edgeLight" />
            <feMergeNode in="gloss" />
          </feMerge>
        </filter>
      </defs>

      {/* Mirrored, squashed, blurred copy that reads as the shadow on the floor. */}
      <g mask="url(#v6-floor-mask)">
        {glyphs({
          transform: 'matrix(1 0 0 -0.32 0 330)',
          fill: '#2f86ff',
          stroke: '#2f86ff',
          opacity: 0.5,
          filter: 'url(#v6-blur-floor)',
        })}
      </g>
      {glyphs({
        className: 'v6-splash__glyphs v6-splash__haze',
        fill: '#7dbdff',
        stroke: '#7dbdff',
        filter: 'url(#v6-blur-haze)',
      })}
      {glyphs({
        className: 'v6-splash__glyphs v6-splash__halo',
        fill: '#ffffff',
        stroke: '#ffffff',
        strokeWidth: 26,
        filter: 'url(#v6-blur-halo)',
      })}
      {glyphs({
        className: 'v6-splash__glyphs v6-splash__halo',
        fill: '#ffffff',
        stroke: '#ffffff',
        strokeWidth: 12,
        filter: 'url(#v6-blur-rim)',
      })}
      {DEPTH.map((color, index) => {
        const step = DEPTH.length - index;
        return glyphs({ fill: color, stroke: color, dx: step * 1.6, dy: step * -0.9 }, color);
      })}
      {glyphs({ fill: 'url(#v6-face)', stroke: 'url(#v6-face)', filter: 'url(#v6-face-fx)' })}
    </svg>
  );
}
