const HEIGHTS = [118, 176, 152, 236, 214, 300, 268, 352, 396, 372, 470];
const GROUND = 800;
const LEVEL = 392;

/** The year drawn like the elevation of a building: columns on the ground line, dimensions at the side, the target as a level. */
export function Elevation({ target }: { target: string }) {
  const left = 150;
  const step = 58;
  const right = left + step * HEIGHTS.length;
  return (
    <svg viewBox="0 0 860 900" preserveAspectRatio="xMidYMax slice" className="h-full w-full" fill="none">
      <g className="stroke-white/45" strokeWidth="1.5">
        {HEIGHTS.map((h, i) => {
          const last = i === HEIGHTS.length - 1;
          return (
            <g key={i} className="raise" style={{ animationDelay: `${i * 45}ms` }}>
              <rect x={left + i * step} y={GROUND - h} width="40" height={h} className={last ? 'fill-spark stroke-spark' : 'fill-white/8'} />
              {!last && <path d={`M${left + i * step} ${GROUND - h + 14}h40`} className="stroke-white/25" />}
            </g>
          );
        })}
        <path d={`M60 ${GROUND}H820`} className="stroke-white/80" strokeWidth="2.5" />
        {Array.from({ length: 25 }, (_, i) => (
          <path key={i} d={`M${76 + i * 30} ${GROUND}l-14 16`} className="stroke-white/35" />
        ))}
      </g>
      <g className="stroke-white/70" strokeWidth="1.5">
        <path d={`M100 ${GROUND - LEVEL}H${right + 24}`} strokeDasharray="14 5 3 5" />
        <path d={`M92 ${GROUND}V${GROUND - LEVEL}M84 ${GROUND + 8}l16 -16M84 ${GROUND - LEVEL + 8}l16 -16`} />
        <path d={`M118 ${GROUND - LEVEL - 2}l-9 -14h18z`} className="fill-white/70" />
      </g>
      <text x="134" y={GROUND - LEVEL - 10} className="fill-white font-mono" fontSize="19">
        {target}
      </text>
    </svg>
  );
}
