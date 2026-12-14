// Decorative, static landscape. Keep illustration pigments local to this artwork.
const colors = {
  sky: "#dceee7",
  mist: "#f9fbef",
  sun: "#f9c963",
  hills: "#a7c8aa",
  ridge: "#74a580",
  foliage: "#38794b",
  shade: "#205941",
  light: "#83b54f",
  lime: "#bdd766",
  crop: "#99c946",
  gold: "#ebc05a",
  straw: "#f8e293",
  clay: "#bf6033",
  roof: "#e78945",
  plaster: "#fff5da",
  wood: "#70482e",
  wall: "#eec989",
};

function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const c = colors;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        fill={c.wood}
        d="M-10 0L-6-47-39-81-8-61-13-108 1-72 23-108 8-55 49-84 7-41 11 0Z"
      />
      <path
        fill={c.shade}
        d="M-74-72Q-112-77-85-112Q-85-146-51-142Q-33-177-3-163Q26-171 44-146Q78-148 76-120Q111-105 85-80Q74-60 50-69Q27-46 0-66Q-20-53-39-69Q-59-57-74-72"
      />
      <path
        fill={c.foliage}
        d="M-94-90Q-106-113-83-124Q-78-154-49-149Q-32-184-1-168Q27-177 43-146Q66-143 65-125Q86-121 77-101Q54-111 43-91Q17-109-3-86Q-28-106-46-86Q-74-103-94-90"
      />
      <path
        fill={c.light}
        d="M-85-122Q-78-154-49-149Q-32-184-1-168Q18-174 30-161Q2-164-5-148Q-26-158-40-132Q-64-141-85-122"
      />
    </g>
  );
}

function Farmhouse() {
  const c = colors;
  return (
    <g transform="translate(1010 324)">
      <path fill={c.wall} d="M0 0V-62L64-105 131-65H203V0Z" />
      <path fill={c.plaster} d="M0 0V-62L62-103 120-62V0Z" />
      <path fill={c.clay} d="M-16-55L59-112H163L226-56H113L59-95-1-55Z" />
      <path fill={c.roof} d="M59-112H163L220-61H119Z" />
      <path
        stroke={c.clay}
        strokeWidth="2"
        fill="none"
        d="M80-106L130-62M100-106L150-62M120-106L170-62M140-106L190-62"
      />
      <path
        fill={c.shade}
        d="M48 0V-47H76V0M12-20V-43H31V-20M88-20V-43H107V-20M144-18V-41H164V-18M178-18V-41H196V-18"
      />
      <circle cx="60" cy="-70" r="7" fill={c.wood} />
      <path fill={c.wood} d="M-10 0H208V6H-10Z" />
    </g>
  );
}

export function Landscape() {
  const c = colors;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 530"
      preserveAspectRatio="none"
      className="block h-full w-full"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor={c.sky} />
          <stop offset=".58" stopColor={c.mist} />
        </linearGradient>
        <linearGradient id="haze">
          <stop offset=".12" stopColor="var(--color-background)" />
          <stop
            offset=".38"
            stopColor="var(--color-background)"
            stopOpacity=".98"
          />
          <stop
            offset=".61"
            stopColor="var(--color-background)"
            stopOpacity="0"
          />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H1440V530H0Z" />
      <circle cx="976" cy="167" r="97" fill={c.straw} opacity=".38" />
      <circle cx="976" cy="167" r="77" fill={c.sun} />
      <g fill="var(--color-card)" opacity=".78">
        <path d="M1030 111Q1042 97 1065 99Q1090 53 1128 89Q1150 81 1162 101L1212 111Z" />
        <path d="M660 155Q683 143 704 146Q732 110 760 141Q790 135 803 151L850 157Z" />
      </g>
      <g stroke={c.shade} fill="none" strokeWidth="3" strokeLinecap="round">
        <path d="M812 100q12-2 20 9 5-14 20-17M763 80q10-1 15 7 3-10 15-12M869 61q9 0 14 7 4-9 12-10" />
      </g>
      <path
        fill={c.hills}
        d="M0 262Q480 100 762 229Q860 158 1040 224Q1275 117 1440 164V530H0Z"
      />
      <path
        fill={c.ridge}
        d="M0 300Q560 126 915 266Q1000 214 1090 233Q1280 156 1440 200V530H0Z"
      />
      <path
        fill={c.foliage}
        d="M0 298Q470 243 730 283Q914 232 1130 270Q1310 229 1440 250V530H0Z"
      />
      {Array.from({ length: 24 }, (_, i) => (
        <Tree
          key={i}
          x={681 + i * 34}
          y={285 + (i % 5) * 3}
          scale={0.13 + ((i * 7) % 11) / 100}
        />
      ))}
      <path fill={c.lime} d="M0 294Q644 264 940 299L1440 258V530H0Z" />
      <path fill={c.gold} d="M640 315Q900 307 1440 264V326L720 360Z" />
      <Tree x={998} y={319} scale={0.47} />
      <Tree x={1240} y={328} scale={0.68} />
      <Farmhouse />
      <Tree x={1346} y={325} scale={1.6} />
      <path
        fill={c.foliage}
        d="M944 334Q941 310 970 313Q994 284 1017 319Q1046 312 1054 332L1178 325Q1193 304 1217 313Q1248 288 1284 304Q1324 279 1356 308Q1402 282 1440 302V355Z"
      />
      <path fill={c.crop} d="M0 349Q600 272 1146 348L1440 324V530H0Z" />
      <path fill={c.gold} d="M312 374Q742 282 1274 362Q900 360 470 454Z" />
      <path fill={c.straw} d="M735 352Q1018 314 1353 375Q990 347 707 401Z" />
      <path fill={c.foliage} d="M510 530Q782 347 1440 317V530Z" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          fill={i % 2 ? c.crop : c.light}
          d={`M${560 + 105 * i} 530Q${840 + 68 * i} ${360 + i * 5} 1440 ${322 + i * 6}Q${853 + 78 * i} ${372 + i * 5} ${622 + 105 * i} 530Z`}
        />
      ))}
      <path fill={c.light} d="M0 311Q507 308 1077 530H0Z" />
      <path fill={c.foliage} d="M0 344Q452 332 1024 530H0Z" />
      <path fill={c.lime} d="M0 380Q396 338 961 530H850Q416 392 0 416Z" />
      <path fill={c.shade} d="M0 415Q455 383 810 530H0Z" />
      <path fill="url(#haze)" d="M0 0H1440V530H0Z" />
      <path fill={c.foliage} d="M0 497Q268 432 716 530H0Z" />
      <path
        fill={c.shade}
        d="M0 518Q335 475 633 530H0ZM1120 530Q1323 460 1440 463V530Z"
      />
      {Array.from({ length: 15 }, (_, i) => (
        <g
          key={i}
          transform={`translate(${1190 + i * 20} 538) rotate(${((i * 13) % 48) - 28}) scale(${0.48 + (i % 4) * 0.16})`}
          fill={c.light}
        >
          <path d="M0 0Q0-64-39-75Q-39-51-6-27L-4 0M0 0Q1-56 34-66Q36-48 4-30L3 0" />
          <path stroke={c.straw} strokeWidth="3" d="M0 0V-112" />
          <path fill={c.gold} d="M0-75Q-27-96-4-101L0-124 5-100Q24-94 0-75" />
        </g>
      ))}
    </svg>
  );
}
