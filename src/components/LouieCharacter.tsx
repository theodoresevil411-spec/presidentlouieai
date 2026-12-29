import { useId } from 'react';

function starPoints(cx: number, cy: number, outer = 8.5, inner = 3.6, points = 5) {
  const arr: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner; const a = (Math.PI / points) * i - Math.PI / 2;
    arr.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return arr.join(' ');
}

export interface LouieProps {
  speaking?: boolean; thinking?: boolean; teaching?: boolean; size?: number | string; className?: string;
  mood?: 'happy' | 'proud' | 'stern';
}

// Animated cartoon President Louie based on the reference photo: white bulldog,
// striped Uncle Sam top hat with blue star band, blue suit, striped shirt, gold buttons and red bow tie.
export function LouieCharacter({ speaking = false, thinking = false, teaching = false, size = 260, className = '', mood = 'happy' }: LouieProps) {
  const uid = useId().replace(/:/g, '');
  const cls = ['louie-svg', speaking ? 'is-speaking' : '', thinking ? 'is-thinking' : '', teaching || speaking ? 'is-teaching' : '', `mood-${mood}`, className].filter(Boolean).join(' ');
  return (
    <svg className={cls} width={size} viewBox="0 0 400 480" role="img" aria-label="President Louie, the bulldog professor">
      <defs>
        <linearGradient id={`fur-${uid}`} x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor="#f1f4f9" /><stop offset="1" stopColor="#cfd8e6" /></linearGradient>
        <linearGradient id={`furShade-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#dbe3ef" /><stop offset="1" stopColor="#b7c3d6" /></linearGradient>
        <linearGradient id={`suit-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a5ce0" /><stop offset="0.5" stopColor="#163ea9" /><stop offset="1" stopColor="#0b236e" /></linearGradient>
        <linearGradient id={`suitLight-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4d82ff" /><stop offset="1" stopColor="#1a45b8" /></linearGradient>
        <linearGradient id={`hatRed-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff4c58" /><stop offset="1" stopColor="#b81c2b" /></linearGradient>
        <linearGradient id={`hatBlue-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f7dff" /><stop offset="1" stopColor="#12358f" /></linearGradient>
        <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff0b0" /><stop offset="0.5" stopColor="#e8b54b" /><stop offset="1" stopColor="#a06c17" /></linearGradient>
        <linearGradient id={`muzzle-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6a707c" /><stop offset="0.5" stopColor="#454a55" /><stop offset="1" stopColor="#2c3039" /></linearGradient>
        <radialGradient id={`tongue-${uid}`} cx="0.5" cy="0.3" r="0.8"><stop offset="0" stopColor="#ffb1c4" /><stop offset="0.6" stopColor="#ff7496" /><stop offset="1" stopColor="#dc466e" /></radialGradient>
        <linearGradient id={`bow-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5560" /><stop offset="0.55" stopColor="#e01f30" /><stop offset="1" stopColor="#9c1020" /></linearGradient>
        <clipPath id={`hatClip-${uid}`}><path d="M128 112 L134 26 Q190 4 246 26 L252 112 Z" /></clipPath>
        <clipPath id={`shirtClip-${uid}`}><path d="M139 305 L190 404 L241 305 Z" /></clipPath>
      </defs>

      {/* ground shadow */}
      <ellipse cx="196" cy="456" rx="142" ry="17" fill="#02060f" opacity="0.55" />

      {/* tail */}
      <path d="M292 404 C332 396 350 420 340 444 C332 430 320 424 300 426 Z" fill={`url(#fur-${uid})`} stroke="#aebdd3" strokeWidth="2" strokeLinejoin="round" />

      {/* body suit */}
      <g>
        <path d="M86 332 C62 358 48 404 56 444 C88 462 150 466 196 462 C244 466 300 458 330 440 C336 398 320 348 286 320 Z" fill={`url(#suit-${uid})`} stroke="#0a1d58" strokeWidth="3" />
        {/* shirt */}
        <path d="M139 305 L190 404 L241 305 Z" fill="#f7f9fd" />
        <g clipPath={`url(#shirtClip-${uid})`}>
          {[149, 163, 178, 193, 208, 223, 235].map((x) => <rect key={x} x={x} y="300" width="8.5" height="112" fill="#d92838" transform={`translate(${x} 300) skewX(${(190 - x) * 0.05}) translate(${-x} -300)`} />)}
          <path d="M139 305 L190 404 L241 305 Z" fill="none" stroke="#c6d0e0" strokeWidth="4" />
          <path d="M139 305 L162 348 L139 330 Z" fill="#e9eef7" opacity="0.75" />
        </g>
        {/* lapels */}
        <path d="M136 303 L190 404 L156 390 L112 328 C118 316 126 306 136 303 Z" fill={`url(#suitLight-${uid})`} stroke="#0d2466" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M244 303 L190 404 L224 390 L268 328 C262 316 254 306 244 303 Z" fill={`url(#suitLight-${uid})`} stroke="#0d2466" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M124 322 L154 374 M258 322 L228 374" stroke="#6a97ff" strokeWidth="1.5" opacity="0.5" fill="none" />
        {/* coat edges & seams */}
        <path d="M190 404 L190 458" stroke="#081848" strokeWidth="3" fill="none" />
        <path d="M88 356 C84 386 84 420 92 444 M294 350 C302 382 304 416 298 438" stroke="#0b2266" strokeWidth="2" fill="none" opacity="0.7" />
        {/* gold buttons */}
        {[[176, 330], [166, 364], [156, 392], [204, 330], [214, 364], [224, 392]].map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r="6.2" fill={`url(#gold-${uid})`} stroke="#7c5414" strokeWidth="1.2" /><circle cx={x - 1.8} cy={y - 2} r="1.7" fill="#fff6cf" opacity="0.8" /></g>
        ))}
        {/* bow tie */}
        <g className="louie-bow">
          <path d="M190 298 C172 282 146 274 136 284 C128 294 134 318 150 322 C166 324 180 310 190 302 Z" fill={`url(#bow-${uid})`} stroke="#7e0c19" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M190 298 C208 282 234 274 244 284 C252 294 246 318 230 322 C214 324 200 310 190 302 Z" fill={`url(#bow-${uid})`} stroke="#7e0c19" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M152 290 C162 292 174 297 182 300 M228 290 C218 292 206 297 198 300" stroke="#ff9aa2" strokeWidth="2" fill="none" opacity="0.65" strokeLinecap="round" />
          <circle cx="190" cy="299" r="11" fill="#d61c2d" stroke="#7e0c19" strokeWidth="2.5" />
          <circle cx="187" cy="296" r="3" fill="#ff8b94" opacity="0.55" />
        </g>
        {/* front paws */}
        <g>
          <ellipse cx="106" cy="447" rx="40" ry="17" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="2.5" />
          <path d="M88 452 L86 460 M104 453 L103 462 M121 452 L123 460" stroke="#8f9fb8" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="286" cy="449" rx="38" ry="16" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="2.5" />
          <path d="M270 454 L268 462 M286 455 L286 463 M302 453 L305 461" stroke="#8f9fb8" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>

      {/* raised teaching arm with pointer */}
      <g className="louie-arm">
        <path d="M276 322 C304 318 328 342 342 368 L356 390 C359 404 345 416 330 414 C316 412 306 396 300 382 L282 352 Z" fill={`url(#suitLight-${uid})`} stroke="#0a1d58" strokeWidth="3" strokeLinejoin="round" />
        <path d="M318 360 L344 396" stroke="#7aa2ff" strokeWidth="2" opacity="0.45" fill="none" />
        <g transform="rotate(8 348 394)">
          <ellipse cx="346" cy="398" rx="27" ry="20" fill={`url(#fur-${uid})`} stroke="#9fb0c8" strokeWidth="2.5" />
          <path d="M334 410 L330 419 M346 412 L345 422 M358 410 L362 418" stroke="#8f9fb8" strokeWidth="2.2" strokeLinecap="round" />
        </g>
        {/* pointer */}
        <g className="louie-pointer">
          <path d="M354 388 L380 286" stroke={`url(#gold-${uid})`} strokeWidth="6" strokeLinecap="round" />
          <path d="M354 388 L380 286" stroke="#fff3c4" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
          <circle cx="381" cy="282" r="7" fill="#ef3340" stroke="#7b0f1b" strokeWidth="2" />
          <circle cx="361" cy="364" r="5" fill={`url(#gold-${uid})`} stroke="#7c5414" strokeWidth="1.2" />
        </g>
      </g>

      {/* head group */}
      <g className="louie-head">
        {/* floppy ears */}
        <path d="M262 150 C296 138 322 164 326 196 C328 214 310 222 298 206 C288 190 276 180 256 184 Z" fill={`url(#furShade-${uid})`} stroke="#a9b8ce" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M274 160 C294 158 308 176 310 194 C300 190 288 178 274 172 Z" fill="#f3b9c5" opacity="0.8" />
        <path d="M112 158 C96 152 82 160 78 176 C82 182 94 180 102 172 Z" fill={`url(#furShade-${uid})`} stroke="#a9b8ce" strokeWidth="2.2" strokeLinejoin="round" />
        {/* head shape with jowls */}
        <path d="M104 190 C100 150 130 120 190 120 C250 120 278 152 274 192 C290 206 294 236 280 256 C292 282 272 308 242 304 C232 326 200 338 178 324 C154 336 122 320 116 298 C88 290 82 258 98 236 C88 218 94 200 104 190 Z" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="3" strokeLinejoin="round" />
        {/* soft forehead wrinkles */}
        <path d="M138 176 C156 168 176 170 190 178 C204 170 224 168 242 176" stroke="#c3cddc" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M148 164 C162 159 178 160 190 166 C202 160 218 159 232 164" stroke="#d3dbe7" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M118 262 C112 280 122 296 142 302 M262 262 C268 280 258 296 238 302" stroke="#bfcada" strokeWidth="2.4" fill="none" strokeLinecap="round" />

        {/* eye patches */}
        <ellipse cx="152" cy="212" rx="27" ry="25" fill="#f7e9d8" opacity="0.75" />
        <ellipse cx="226" cy="212" rx="27" ry="25" fill="#f7e9d8" opacity="0.75" />

        {/* eyes */}
        <g className="louie-eyes">
          <g>
            <ellipse cx="152" cy="211" rx="18" ry="17" fill="#fffdf8" stroke="#7d8798" strokeWidth="2.4" />
            <circle cx="153" cy="213" r="11.5" fill="#7c4a1e" />
            <circle cx="153" cy="213" r="9" fill="#9a6027" />
            <circle cx="154" cy="213" r="5.5" fill="#120d09" />
            <circle cx="149.5" cy="208.5" r="3.4" fill="#ffffff" />
            <circle cx="157" cy="217" r="1.5" fill="#ffffff" opacity="0.75" />
            <path className="louie-lid" d="M134 211 C136 194 168 194 170 211 C166 199 138 199 134 211 Z" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="1.8" />
          </g>
          <g>
            <ellipse cx="226" cy="211" rx="18" ry="17" fill="#fffdf8" stroke="#7d8798" strokeWidth="2.4" />
            <circle cx="225" cy="213" r="11.5" fill="#7c4a1e" />
            <circle cx="225" cy="213" r="9" fill="#9a6027" />
            <circle cx="224" cy="213" r="5.5" fill="#120d09" />
            <circle cx="220" cy="208.5" r="3.4" fill="#ffffff" />
            <circle cx="228" cy="217" r="1.5" fill="#ffffff" opacity="0.75" />
            <path className="louie-lid" d="M208 211 C210 194 242 194 244 211 C240 199 212 199 208 211 Z" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="1.8" />
          </g>
        </g>
        {/* eyebrows */}
        <path className="louie-brow brow-left" d="M128 188 C140 177 160 175 175 182" stroke="#8c97a8" strokeWidth="5.5" fill="none" strokeLinecap="round" />
        <path className="louie-brow brow-right" d="M204 182 C219 175 239 177 251 188" stroke="#8c97a8" strokeWidth="5.5" fill="none" strokeLinecap="round" />

        {/* muzzle */}
        <path d="M138 248 C144 226 170 222 190 232 C210 222 236 226 242 248 C254 264 250 290 232 300 C216 314 164 314 148 300 C130 290 126 264 138 248 Z" fill={`url(#muzzle-${uid})`} stroke="#2a2e37" strokeWidth="2.4" />
        <path d="M148 296 C160 314 220 314 232 296 C226 322 208 332 190 330 C172 332 154 322 148 296 Z" fill={`url(#furShade-${uid})`} stroke="#a9b8ce" strokeWidth="2.2" />
        <path d="M166 262 C162 272 164 284 170 292 M214 262 C218 272 216 284 210 292" stroke="#2b2f38" strokeWidth="2" fill="none" opacity="0.55" strokeLinecap="round" />

        {/* nose */}
        <path d="M168 244 C170 228 210 228 212 244 C218 258 204 268 190 268 C176 268 162 258 168 244 Z" fill="#17191f" stroke="#0a0b0e" strokeWidth="2" />
        <ellipse cx="181" cy="240" rx="9" ry="4" fill="#ffffff" opacity="0.2" transform="rotate(-12 181 240)" />
        <ellipse cx="179" cy="251" rx="4.5" ry="3" fill="#000" opacity="0.7" />
        <ellipse cx="201" cy="251" rx="4.5" ry="3" fill="#000" opacity="0.7" />

        {/* mouth + tongue */}
        <g className="louie-mouth">
          <path d="M154 280 Q190 264 226 280 Q220 302 190 304 Q160 302 154 280 Z" fill="#3d0d18" stroke="#1b0a0f" strokeWidth="2.2" />
          <path d="M168 281 L175 290 L182 282 Z M198 282 L205 290 L212 281 Z" fill="#fffdf8" />
          <g className="louie-tongue">
            <path d="M171 287 Q190 276 209 287 Q212 306 196 314 Q190 318 184 314 Q168 306 171 287 Z" fill={`url(#tongue-${uid})`} stroke="#b9325a" strokeWidth="2" />
            <path d="M190 290 L190 308" stroke="#d14973" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
            <ellipse cx="182" cy="294" rx="3.5" ry="6" fill="#ffffff" opacity="0.25" />
          </g>
        </g>
        {/* chin folds */}
        <path d="M166 326 Q190 334 214 326" stroke="#a9b8ce" strokeWidth="2.2" fill="none" strokeLinecap="round" />

        {/* top hat */}
        <g className="louie-hat" transform="rotate(-5 190 100)">
          <path d="M128 112 L134 26 Q190 4 246 26 L252 112 Z" fill="#f8fafd" stroke="#b6c2d4" strokeWidth="2.5" />
          <g clipPath={`url(#hatClip-${uid})`}>
            {[143, 177, 211, 245].map((x) => <rect key={x} x={x - 9} y="0" width="18" height="116" fill={`url(#hatRed-${uid})`} />)}
            <path d="M134 26 Q190 8 246 26" stroke="#ffffff" strokeWidth="5" fill="none" opacity="0.5" />
            <path d="M122 84 Q190 72 258 84 L258 114 Q190 102 122 114 Z" fill={`url(#hatBlue-${uid})`} stroke="#0e2c7a" strokeWidth="2.5" />
            <polygon points={starPoints(148, 96, 8.8, 3.8)} fill="#ffffff" />
            <polygon points={starPoints(178, 101, 8.2, 3.5)} fill="#ffffff" />
            <polygon points={starPoints(210, 100, 8.2, 3.5)} fill="#ffffff" />
            <polygon points={starPoints(238, 93, 8.4, 3.6)} fill="#ffffff" opacity="0.95" />
          </g>
          <path d="M128 112 L134 26 Q190 4 246 26 L252 112 Z" fill="none" stroke="#a9b6ca" strokeWidth="2.5" />
          {/* brim */}
          <path d="M94 112 Q190 84 294 102 Q306 110 296 122 Q190 112 100 134 Q86 126 94 112 Z" fill={`url(#fur-${uid})`} stroke="#a9b8ce" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M102 122 Q190 104 288 114" stroke="#ffffff" strokeWidth="2.5" fill="none" opacity="0.7" />
          <path d="M104 135 Q190 114 292 125" stroke="#5d6d85" strokeWidth="4" fill="none" opacity="0.28" strokeLinecap="round" />
        </g>
        {/* shadow under brim */}
        <path d="M108 132 Q190 112 274 128 Q250 134 190 128 Q130 130 108 132 Z" fill="#0a1730" opacity="0.16" />
      </g>

      {/* thinking bubbles */}
      <g className="louie-thought">
        <circle cx="330" cy="106" r="7" fill="#0f2244" stroke="#6aa0ff" strokeWidth="2.5" />
        <circle cx="346" cy="86" r="5" fill="#0f2244" stroke="#6aa0ff" strokeWidth="2.2" />
        <g className="louie-thought-cloud">
          <ellipse cx="356" cy="46" rx="38" ry="27" fill="#0d1e3d" stroke="#6aa0ff" strokeWidth="2.5" />
          <text x="356" y="57" textAnchor="middle" fontSize="32" fontWeight="800" fill="#ffd66b" fontFamily="Oswald, sans-serif">?</text>
        </g>
      </g>
    </svg>
  );
}

export function LouieBadge({ size = 46, speaking = false }: { size?: number; speaking?: boolean }) {
  return <span className={`louie-badge ${speaking ? 'speaking' : ''}`} style={{ width: size, height: size }}><LouieCharacter size={size * 1.34} speaking={speaking} /></span>;
}
