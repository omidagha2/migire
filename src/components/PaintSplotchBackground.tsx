/**
 * Seamless marker-stroke & ink-sketch vector pattern inspired by the user's artwork:
 * diagonal sky-cyan sweeps, overlapping lemon-yellow chisel blocks, coral-pink & poppy-red
 * streaks, deep cobalt patches, and expressive thin black/ink wave & crosshatch lines.
 * Zero raster images.
 */
export function PaintSplotchBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#fffef9] dark:bg-[#0a101f]"
    >
      <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id="marker-sketch-pattern"
            width="600"
            height="600"
            patternUnits="userSpaceOnUse"
          >
            {/* 1. Sweeping Sky Cyan Chisel-Marker Streaks */}
            <g
              strokeLinecap="butt"
              className="opacity-[0.38] dark:opacity-[0.22]"
            >
              <path
                d="M-30 140 L240 28 M35 205 L340 65 M120 340 L485 170 M-20 455 L290 315 M230 565 L590 390 M390 120 L625 18"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="34"
              />
              <path
                d="M15 245 L395 75 M265 450 L620 285 M-40 570 L215 455"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="22"
              />
            </g>

            {/* 2. Lemon & Sunflower Yellow Overlapping Marker Blocks */}
            <g className="opacity-[0.44] dark:opacity-[0.22]">
              <path
                d="M72 48 L145 14 L182 88 L108 124 Z"
                fill="#fde047"
              />
              <path
                d="M312 108 L412 52 L448 134 L344 188 Z"
                fill="#facc15"
              />
              <path
                d="M36 226 L132 178 L166 286 L68 332 Z"
                fill="#fde047"
              />
              <path
                d="M204 282 L310 232 L346 336 L236 382 Z"
                fill="#facc15"
              />
              <path
                d="M440 202 L526 158 L558 242 L472 288 Z"
                fill="#fde047"
              />
              <path
                d="M110 470 L212 426 L246 520 L144 562 Z"
                fill="#fde047"
              />
              <path
                d="M352 438 L442 396 L474 494 L384 536 Z"
                fill="#facc15"
              />
            </g>

            {/* 3. Coral-Pink & Poppy Orange-Red Marker Sweeps & Dabs */}
            <g className="opacity-[0.36] dark:opacity-[0.24]">
              <path
                d="M210 385 L560 225 M270 432 L610 278"
                fill="none"
                stroke="#fb7185"
                strokeWidth="28"
                strokeLinecap="round"
              />
              <path
                d="M-20 400 L145 322 M395 580 L585 495"
                fill="none"
                stroke="#f43f5e"
                strokeWidth="22"
                strokeLinecap="round"
              />
              {/* Poppy red-orange bold marker blobs */}
              <path
                d="M510 356 C534 342, 566 364, 560 404 C554 434, 524 446, 502 426 C488 402, 492 368, 510 356 Z"
                fill="#f97316"
              />
              <path
                d="M498 504 C526 488, 558 510, 552 552 C546 582, 514 592, 492 570 C478 544, 482 516, 498 504 Z"
                fill="#ef4444"
              />
              {/* Quick red diagonal dashes */}
              <path
                d="M190 95 L206 135 M204 88 L220 128 M218 82 L234 122 M232 76 L248 116"
                fill="none"
                stroke="#ef4444"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d="M84 368 L100 408 M98 360 L114 400 M112 354 L128 394 M126 348 L142 388"
                fill="none"
                stroke="#ef4444"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </g>

            {/* 4. Deep Cobalt / Ultramarine Chisel Blocks */}
            <g className="opacity-[0.34] dark:opacity-[0.30]">
              <path
                d="M466 22 L564 14 L570 52 L472 58 Z"
                fill="#1d4ed8"
              />
              <path
                d="M156 238 L206 232 L214 294 L164 300 Z"
                fill="#2563eb"
              />
              <path
                d="M416 498 L462 490 L474 538 L428 546 Z"
                fill="#1d4ed8"
              />
              <path
                d="M274 548 L338 542 L352 588 L286 594 Z"
                fill="#1e40af"
              />
              <rect
                x="412"
                y="98"
                width="16"
                height="34"
                rx="3"
                transform="rotate(-12 412 98)"
                fill="#2563eb"
              />
            </g>

            {/* 5. Sketchy Parallel Ink Wave Lines & Micro-Crosses */}
            <g
              fill="none"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="stroke-slate-900 opacity-[0.26] dark:stroke-slate-200 dark:opacity-[0.18]"
            >
              {/* Flowing parallel waves sweeping diagonally */}
              <path d="M-10 155 C140 120, 320 90, 610 42" />
              <path d="M-10 172 C140 137, 320 107, 610 59" />
              <path d="M-10 189 C140 154, 320 124, 610 76" />

              <path d="M50 445 C220 400, 390 350, 610 288" />
              <path d="M50 462 C220 417, 390 367, 610 305" />

              {/* Sketchy crosshatches & little X marks */}
              <path d="M318 76 L330 88 M330 76 L318 88" />
              <path d="M338 68 L350 80 M350 68 L338 80" />
              <path d="M358 60 L370 72 M370 60 L358 72" />

              <path d="M262 316 L296 294 M276 328 L310 306" strokeWidth="2.2" />
              <path d="M104 494 L142 478 M112 508 L150 492" strokeWidth="2.2" />
              <path d="M44 26 L76 62 M58 22 L88 56" strokeWidth="1.8" />
            </g>
          </pattern>
        </defs>

        <rect
          width="100%"
          height="100%"
          fill="url(#marker-sketch-pattern)"
        />
      </svg>

      {/* Soft paper veil so foreground typography & HeroUI surfaces pop cleanly */}
      <div className="absolute inset-0 bg-[#fffef9]/48 dark:bg-[#0a101f]/68" />
    </div>
  );
}
