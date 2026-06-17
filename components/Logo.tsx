// TokenForge mark: a hexagonal web3 token on an anvil, struck by a blacksmith
// hammer. Self-contained SVG so it needs no asset fetch.
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="tfTile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#161d28" />
          <stop offset="1" stopColor="#080b10" />
        </linearGradient>
        <linearGradient id="tfSteel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef2f8" />
          <stop offset="1" stopColor="#8593a8" />
        </linearGradient>
        <linearGradient id="tfSteelD" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8392a8" />
          <stop offset="1" stopColor="#3d4862" />
        </linearGradient>
        <linearGradient id="tfTok" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#62a9ff" />
          <stop offset="1" stopColor="#0070f3" />
        </linearGradient>
        <radialGradient id="tfSpark" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6dd" />
          <stop offset="0.45" stopColor="#ffb84d" />
          <stop offset="1" stopColor="#ff8a00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="256" height="256" rx="56" fill="url(#tfTile)" />
      <rect x="3" y="3" width="250" height="250" rx="53" fill="none" stroke="#2a3342" strokeWidth="2" />
      <g stroke="#252d3b" strokeWidth="2" strokeLinejoin="round">
        <polygon points="70,166 70,184 46,174" fill="url(#tfSteel)" />
        <rect x="68" y="164" width="112" height="18" rx="4" fill="url(#tfSteel)" />
        <polygon points="92,182 164,182 152,198 104,198" fill="url(#tfSteelD)" />
        <rect x="84" y="198" width="88" height="16" rx="5" fill="url(#tfSteel)" />
      </g>
      <polygon points="86,132 102,104 134,104 150,132 134,160 102,160" fill="#0b1422"
        stroke="url(#tfTok)" strokeWidth="7" strokeLinejoin="round" />
      <polygon points="100,132 109,116 127,116 136,132 127,148 109,148" fill="none"
        stroke="#62a9ff" strokeWidth="3" strokeOpacity="0.5" strokeLinejoin="round" />
      <circle cx="150" cy="108" r="24" fill="url(#tfSpark)" />
      <g transform="rotate(34 150 108)">
        <rect x="146" y="-2" width="13" height="92" rx="6.5" fill="url(#tfSteelD)" />
        <rect x="124" y="86" width="58" height="26" rx="6" fill="url(#tfSteel)" stroke="#252d3b" strokeWidth="2" />
        <rect x="170" y="90" width="12" height="18" rx="3" fill="url(#tfSteelD)" />
        <polygon points="124,90 116,99 124,108" fill="url(#tfSteelD)" />
      </g>
    </svg>
  );
}
