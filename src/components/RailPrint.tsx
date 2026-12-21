// A local woodblock-style panorama so the cover also works offline.
export function RailPrint() {
  return <svg aria-hidden="true" className="rail-print" viewBox="0 0 740 260" preserveAspectRatio="xMaxYMax slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#c3d6d5"/><stop offset=".62" stopColor="#ffedcf"/></linearGradient>
      <linearGradient id="lake" x2="0" y2="1"><stop stopColor="#bad1c9"/><stop offset="1" stopColor="#5d8f93"/></linearGradient>
      <path id="pine" d="M0 0l-5 15 2-1-6 11 4-1-7 11 9-1v5h5v-6l10 2-7-11 4 1-6-12 3 2Z"/>
      <g id="car">
        <rect width="78" height="22" rx="3" fill="#9c3624"/>
        <path d="M0 3h78v10H0z" fill="#fbe4b8"/>
        <path d="M1 1H77M3 22H75" stroke="#243e47" strokeWidth="2"/>
        {[3,16,25,34,43,52,65].map(x => <rect key={x} x={x} y="5" width="7" height="6" rx=".8" fill="#294857"/>)}
        <path d="M12 3v16M63 3v16M1 16h76" stroke="#dc774c" strokeWidth="1.3"/>
        <rect x="20" y="-3" width="26" height="3" fill="#556163"/>
      </g>
      <filter id="paperGrain"><feTurbulence baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/></filter>
    </defs>
    <path fill="url(#sky)" d="M0 0h740v260H0z"/>
    <circle cx="548" cy="80" r="46" fill="#d65938"/>
    <g fill="#fff4da" opacity=".85">
      <path d="M420 61h184l-42-4h-66l-9-3h-36zm89 6h148l-22-3H532zM122 71h173l-29-5h-86zM638 35h80l-19-4h-43z"/>
      <path d="M246 104h410l-20-5-129-1-41-6-125 4z"/>
    </g>
    <path d="M70 173Q255 139 362 48L390 46Q503 141 677 165Z" fill="#537588"/>
    <path d="M202 140L361 48l-56 66 20-12-20 23 66-69-13 43 20-40 42 55-4-16 61 45-138 16z" fill="#65889a"/>
    <path d="M294 98q40-25 68-50l11 1 9-3 8 1q30 26 68 50l-34-15 11 15-33-22 6 16-23-26 2 17-12-13-18 27 9-25-38 32 16-23-38 26 19-19Z" fill="#fff5df"/>
    <path d="M0 144l171-24 53 6 60-12 62 21 66-8 56-18 54 8 39-11 22 4 91-25 66-3v102H0Z" fill="#829c99"/>
    <path d="M0 168l140-33 59-3 58-8 101 26 48-7 46 8 84-23 36 2 66-21 42 7 60-32v100H0Z" fill="#496e72"/>
    <path fill="url(#lake)" d="M0 159h740v101H0z"/>
    <path d="M0 158h650l-340 8h104l-144 7H83zM392 175l158-6 98 2-137 2zM401 246l57-3 140 1-120 3z" fill="#ffe5b2"/>
    <g fill="#294e54">
      <path d="M740 107L615 139l-43 18-65 7 233 5z"/>
      {Array.from({length: 55}, (_, i) => <use key={i} href="#pine" transform={`translate(${555+i*3.6} ${154-i*.91}) scale(${.19+(i%7)*.047}) translate(0 -30)`}/>)}
    </g>
    <g fill="#233f48">
      <path d="M178 215H740v6H178z"/>
      {[316,412,508,604,700].map(x => <path key={x} transform={`translate(${x} 219)`} d="M-12 0h24L5 9l2 45H-7l2-45z"/>)}
      <path d="M280 234h460M280 220l24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14" stroke="#233f48" strokeWidth="2" fill="none"/>
      <path d="M260 208h460M260 212h460" stroke="#233f48" />
      <path d="M200 146q8-10 18-4-7-2-12 6-9-3-14 0zm29-12q9-11 17-7-9 1-14 10-9-3-15 0z" transform="translate(60 -78)"/>
    </g>
    {[0,1,2,3].map(i => <use key={i} href="#car" x={324 + 79*i} y={192}/>)}
    <path d="M0 170l204-4 83 49 112 45H0zM740 182l-80 19-86 59h166z" fill="#254650"/>
    {[...Array(28)].map((_, i) => <use key={i} fill="#193944" href="#pine" transform={`translate(${i<16?770-i*10:129+i*6} ${i<16?166+i*5:222}) scale(${.85+i%5*.36}) translate(0 -30)`}/>)}
    <rect width="740" height="260" filter="url(#paperGrain)" opacity=".24" style={{mixBlendMode:'multiply'}}/>
  </svg>
}
