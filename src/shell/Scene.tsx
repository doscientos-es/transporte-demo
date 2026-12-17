// The illustration shares the same two projected axes as the loading bays and road.
function Wheel({ x, y = 0 }: { x: number; y?: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <circle r="19" cx="4" cy="-3" fill="#162447" />
      <circle r="19" fill="#233665" />
      <circle r="12" fill="#d2e0fa" />
      <circle r="8" fill="#8397ce" />
      <circle r="5" fill="#e2ecff" />
      {[0, 60, 120, 180, 240, 300].map((i) => (
        <circle key={i} transform={'rotate(' + i + ')'} cy={-9.5} r={1.2} fill="#435683" />
      ))}
    </g>
  )
}
export function TruckArt({ small = false, color = '#3458eb' }: { small?: boolean; color?: string }) {
  const w = small ? 146 : 284
  return (
    <g>
      <g transform="matrix(1 .46 .9 -.45 2 3)">
        <rect x="-7" y="-6" width={w + 98} height="119" rx="18" fill="#233979" opacity=".14" />
      </g>
      <g transform="matrix(1 .46 0 1 0 0)">
        <rect x="4" y="-46" width={w + 56} height="27" rx="5" fill="#172c60" />
        <rect x="5" y="-39" width={w + 24} height="12" fill="#364b81" />
        <rect x="2" y="-144" width={w} height="106" rx="2" fill={color} />
        <path
          d={'M2 -144H' + (w + 2) + 'v4H2ZM2 -43H' + (w + 2) + 'v5H2Z'}
          fill="#193da8"
          opacity=".5"
        />
        <path d={'M4 -140H' + w + 'M4 -42H' + w} stroke="#fff" opacity=".55" strokeWidth="1.5" />
        <g transform={'translate(' + w * 0.13 + ' -110) scale(' + (small ? 0.62 : 1) + ')'} fill="#fff">
          <path d="M7.8 2H41L35.8 12H2.6L7.8 2ZM13.8 15H26.5L15.5 36H2.8L13.8 15ZM30 15H34.3L23.3 36H19L30 15Z" />
          <text x="44" y="34" fontWeight="760" fontSize="47" letterSpacing="-3.2" fill="white">
            Tramo
          </text>
        </g>
        {Array.from({ length: small ? 3 : 6 }, (_, i) => (
          <rect key={i} x={12 + i * 48} y="-39" width="9" height="4" rx="1" fill="#ffb24c" />
        ))}
        <rect x={w - 106} y="-40" width="52" height="21" rx="4" fill="#8095ca" />
        <rect x={w - 103} y="-39" width="50" height="14" rx="4" fill="#c6d6f4" />
        <Wheel x={32} y={-18} />
        {!small && (
          <>
            <Wheel x={74} y={-18} />
            <Wheel x={116} y={-18} />
          </>
        )}
        <Wheel x={w - 26} y={-18} />
      </g>
      <path
        d={'M2 -143L92 -188l' + w + ' ' + w * 0.46 + '-90 45Z'}
        fill={small ? '#ffb378' : '#6d8dff'}
      />
      <g transform={'translate(' + (w + 2) + ' ' + w * 0.46 + ')'}>
        <path d="M0 -143L90 -188V-82L0 -37Z" fill="#1e3ba2" />
        <path
          d="M9 -126L99 -171L144 -168Q157 -166 163 -145L174 -118L84 -73L72 -105Q66 -122 51 -125Z"
          fill="#fff"
        />
        <path d="M10 -126L100 -171L142 -168L52 -123Z" fill="#f3f6ff" />
        <path
          d="M14 -125L49 -122Q66 -121 70 -106L84 -73V-20H72Q70 -42 50 -42Q31 -41 29 -21H9V-121Z"
          fill="#e2ebff"
        />
        <path d="M15 -115H62L67 -106H15Z" fill="#a3b8e3" />
        <path d="M32 -100H67L79 -68H32Z" fill="#17315e" />
        <path d="M35 -98H62L36 -73Z" fill="#466699" />
        <path d="M15 -67H30L71 -57V-49L15 -53Z" fill={color} />
        <rect x="22" y="-62" width="10" height="4" rx="2" fill="#364b81" />
        <Wheel x={51} y={-18} />
        <g transform="matrix(.9 -.45 0 1 84 0)">
          <path d="M0 -73H100V-24Q98 -17 94 -17H0Z" fill="#b2c7ee" />
          <rect x="7" y="-53" width="86" height="30" rx="3" fill="#193260" />
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={'M11 ' + (-48 + 6 * i) + 'h78'} stroke="#6682ae" strokeWidth="2" />
          ))}
          <path d="M1 -54H18V-44H1ZM82 -54H99V-44H82Z" fill="#fff4d8" />
          <rect x="37" y="-26" width="26" height="8" fill="white" rx="1" />
          <rect x="47" y="-62" width="10" height="7" rx="2" fill={color} />
          <path d="M0 -17H96L99 -24H1Z" fill="#344b7a" />
        </g>
        <path d="M71 -102L161 -147L174 -118L84 -73Z" fill="#162b55" />
        <path d="M77 -100L157 -140L135 -104L86 -80Z" fill="#284676" />
        <path d="M118 -121L127 -126L107 -92L98 -87Z" fill="#426392" />
        <rect x="68" y="-86" width="10" height="21" rx="3" fill="#142955" />
        <rect x="165" y="-136" width="10" height="17" rx="3" fill="#13294d" />
      </g>
    </g>
  )
}

function Warehouse({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path d="M0 0L260 120L429 35L170 -85Z" fill="#788ecc" opacity=".13" />
      <path d="M0 -100L170 -185L430 -65L260 20Z" fill="#fcfdff" />
      <path d="M0 -100L260 20V120L0 0Z" fill="#d0ddfb" />
      <path d="M260 20L430 -65V35L260 120Z" fill="#adbfeb" />
      <g transform="matrix(1 .46 0 1 0 0)">
        <rect y="-90" width="260" height="11" fill={n === 1 ? '#8aa5ff' : '#8ca0ce'} />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={'translate(' + (i * 62 + 12) + ' 0)'}>
            <rect y="-56" width="46" height="56" fill="#9ab0e0" />
            <rect x="4" y="-52" width="38" height="48" fill="#526ea9" />
            {[1, 2, 3, 4, 5].map((j) => (
              <rect key={j} x="4" y={-50 + j * 8} width="38" height="2" fill="#607fb9" />
            ))}
            <text x="12" y="-61" fill="#536da8" fontSize="11" fontWeight="700">
              {n}0{i + 1}
            </text>
          </g>
        ))}
      </g>
      <g transform="matrix(1 .46 .9 -.45 0 -102)" fill="#e6edff">
        {[0, 1, 2].map((i) => (
          <rect key={i} x="22" y={20 + i * 55} width="207" height="30" />
        ))}
      </g>
    </g>
  )
}
export function FreightScene() {
  return (
    <svg className="freight-scene" viewBox="0 0 670 710" aria-hidden="true" fill="none">
      <g opacity=".76">
        <Warehouse x={274} y={96} n={1} />
        <Warehouse x={558} y={228} n={2} />
      </g>
      <g transform="matrix(1 .46 .9 -.45 -240 307)">
        <rect x="-10" width="1350" height="369" fill="#cfdbf4" />
        <path d="M0 9H1300M0 362H1300" stroke="#f8fbff" strokeWidth="8" />
        <path d="M0 180H1300" stroke="#fff" strokeWidth="5" strokeDasharray="37 37" />
        <path d="M0 185H1300" stroke="#aabce6" strokeWidth="1" />
      </g>
      <g transform="translate(364 202) scale(.43)">
        <TruckArt small color="#fa8334" />
      </g>
      <g transform="translate(100 380) scale(1.02)">
        <TruckArt />
      </g>
      <g transform="matrix(1 .46 .9 -.45 -250 350)">
        <path d="M0 0H1200" stroke="#aabcdf" strokeWidth="5" />
        <path d="M0 -7H1200" stroke="white" strokeWidth="5" />
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <g key={n} transform={'translate(' + (168 + n * 115) + ' -65)'}>
            <rect width="68" height="35" rx="8" fill="#d4e4ff" />
            <path d="M0 -18H68M0 51H68" stroke="#fff" strokeWidth="3" />
          </g>
        ))}
      </g>
      <g transform="translate(-60 627) scale(.82)">
        <Warehouse x={0} y={0} n={3} />
      </g>
    </svg>
  )
}
