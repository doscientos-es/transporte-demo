import type { Vehicle } from '@/core/model'

function Wheel({ x }: { x: number }) {
  return (
    <g transform={'translate(' + x + ' 107)'}>
      <circle r={15} fill="#172a51" />
      <circle r={11.4} fill="#314568" />
      <circle r={8.6} fill="#cedbf8" />
      <circle r={5.8} fill="#94abd0" />
      <circle r={3.5} fill="#e1e9ff" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <circle key={deg} r={0.9} transform={'rotate(' + deg + ')'} cy={-6} fill="#405276" />
      ))}
    </g>
  )
}
function Wordmark({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + scale + ')'} fill="#fff">
      <path d="M7.8 2H41L35.8 12H2.6L7.8 2ZM13.8 15H26.5L15.5 36H2.8L13.8 15ZM30 15H34.3L23.3 36H19L30 15Z" />
      <text x="44" y="34" fontWeight="760" fontSize="47" letterSpacing="-3.2" fill="white">
        Tramo
      </text>
    </g>
  )
}

export function VehicleArt({ item }: { item: Vehicle }) {
  const trailer = item.type === 'trailer',
    truck = item.type === 'truck',
    van = item.type === 'van'
  const end = trailer ? 350 : truck ? 264 : 208
  const head = truck ? 277 : 217
  const width = trailer ? 364 : van ? 290 : head + 81
  const logo = (end - 20) / 375
  const axles = trailer ? [53, 87, 121] : truck ? [49, 83, 117, 249, head + 39] : [63, head + 39]
  return (
    <svg
      viewBox={'0 0 ' + width + ' 138'}
      className="rf-drawing"
      role="img"
      aria-label={'Representación de ' + item.model}
    >
      <rect x={9} y={119} height={6} width={width - 18} rx={3} fill="#c2cef0" opacity={0.75} />
      {van ? (
        <g>
          <path
            d="M19 97V45Q19 27 33 27H185Q198 27 207 37L239 69L262 75Q271 79 271 89V104H19Z"
            fill="#d2e0fa"
            stroke="#a9bfe4"
            strokeWidth="1.5"
          />
          <path d="M19 47Q19 27 33 27H165V90H19Z" fill="#3657ef" />
          <path d="M33 30H162V87H23V43Q23 30 33 30Z" stroke="#86a1ff" fill="none" />
          <path d="M19 95H271V104H19Z" fill="#38537a" />
          <path d="M176 34H191Q198 34 204 40L232 68H176Z" fill="#162e59" />
          <path d="M178 37H199L178 62Z" fill="#54719a" />
          <path d="M168 32V93H212V75H233V69M94 30V93" stroke="#9bb1da" fill="none" strokeWidth={1} />
          <path d="M174 75H183M222 63H231V71H222Z" stroke="#273d67" strokeWidth={3} fill="#273d67" />
          <path d="M259 78L269 81V87H259Z" fill="#ffb951" />
          <rect x={18} y={75} width={5} height={12} rx={1} fill="#ff8577" />
          <Wordmark x={45} y={47} scale={0.56} />
          <Wheel x={62} />
          <Wheel x={232} />
        </g>
      ) : (
        <g>
          <rect
            x={13}
            y={86}
            width={trailer ? end - 16 : width - 32}
            height={13}
            rx={3}
            fill="#1e3463"
          />
          <rect x={12} y={14} width={end - 12} height={72} rx={2} fill="#3657ef" />
          <path d={'M15 17H' + (end - 3) + 'V82H15Z'} stroke="#718aff" strokeWidth={1.3} fill="none" />
          <path d={'M13 85H' + end} stroke="#2246ac" strokeWidth={4} />
          {Array.from({ length: Math.floor((end - 32) / 42) }, (_, i) => (
            <rect key={i} x={24 + i * 42} y={83} width={7} height={3} rx={0.5} fill="#ffbf5b" />
          ))}
          <rect x={end - 103} y={89} width={54} height={19} rx={3} fill="#a2b7db" />
          <rect x={end - 101} y={91} width={50} height={9} rx={2} fill="#dce8ff" />
          <Wordmark x={44} y={51 - 21 * logo} scale={logo} />
          {item.equipment.includes('Frío') && (
            <g>
              <rect x={end - 19} y={21} width={12} height={26} rx={3} fill="#e7edff" />
              <path d={'M' + (end - 17) + ' 29h8m-8 4h8m-8 4h8'} stroke="#8193bf" />
            </g>
          )}
          {trailer ? (
            <path d="M274 94v25h-5V94m-7 25h20" stroke="#293b62" strokeWidth={3} />
          ) : (
            <g transform={'translate(' + head + ' 0)'}>
              <path
                d="M0 98V26Q0 21 5 21H34Q47 21 52 35L65 67V102H55Q52 88 39 88Q25 88 22 102H0Z"
                fill="#d2e0fa"
                stroke="#a9bfe4"
                strokeWidth="1.5"
              />
              <path d="M4 35H52L60 57H4Z" fill="#afc7f1" />
              <path d="M20 39H50L60 65H20Z" fill="#122b57" />
              <path d="M23 41H45L22 59Z" fill="#4a638d" />
              <path d="M3 73H65V82H3Z" fill="#3657ef" />
              <path d="M19 21V87M22 69H31M59 50H67V61H64" fill="none" stroke="#6880a9" strokeWidth={2} />
              <rect x={57} y={89} width={9} height={9} rx={1.5} fill="#ffb951" />
              <rect x={1} y={91} width={14} height={12} rx={1.5} fill="#879fc7" />
            </g>
          )}
          {axles.map((x) => (
            <Wheel key={x} x={x} />
          ))}
        </g>
      )}
    </svg>
  )
}
