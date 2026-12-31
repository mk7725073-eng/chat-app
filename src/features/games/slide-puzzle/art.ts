/* Slide Master ki picture: raat mein jaadui castle (SVG, no image files). */
function buildArt() {
  let stars = "";
  for (let i = 0; i < 40; i++) {
    const x = (i * 73) % 300,
      y = (i * 37) % 140,
      r = (i % 3) * 0.5 + 0.6;
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff3c9" opacity="${0.4 + (i % 4) * 0.15}"/>`;
  }
  const win = (x: number, y: number) =>
    `<rect x="${x}" y="${y}" width="7" height="11" rx="3.5" fill="#ffd56b"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0730"/><stop offset=".5" stop-color="#5a1248"/><stop offset=".85" stop-color="#d9605a"/><stop offset="1" stop-color="#f6b36b"/></linearGradient>
  <radialGradient id="moon" cx="40%" cy="40%"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#f3d98d"/></radialGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#fff3c9" stop-opacity=".5"/><stop offset="1" stop-color="#fff3c9" stop-opacity="0"/></radialGradient>
  <linearGradient id="wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a1240"/><stop offset=".5" stop-color="#5b2160"/><stop offset="1" stop-color="#2a0b30"/></linearGradient>
  <linearGradient id="roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#e6a92a"/><stop offset="1" stop-color="#8a5a0c"/></linearGradient>
  <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0d38"/><stop offset="1" stop-color="#12030f"/></linearGradient></defs>
  <rect width="300" height="300" fill="url(#sky)"/>${stars}
  <circle cx="232" cy="62" r="60" fill="url(#glow)"/><circle cx="232" cy="62" r="26" fill="url(#moon)"/>
  <circle cx="224" cy="56" r="4" fill="#e9cf88" opacity=".6"/><circle cx="240" cy="70" r="3" fill="#e9cf88" opacity=".5"/>
  <path d="M0 205 L45 160 L80 185 L130 140 L170 175 L215 135 L260 172 L300 150 L300 230 L0 230Z" fill="#4a1a55" opacity=".85"/>
  <path d="M0 222 L60 196 L110 214 L170 192 L230 212 L300 194 L300 240 L0 240Z" fill="#2a0b24"/>
  <!-- castle -->
  <rect x="112" y="128" width="76" height="102" fill="url(#wall)"/>
  <path d="M112 128 h10 v-8 h9 v8 h9 v-8 h9 v8 h9 v-8 h9 v8 h9 v-8 h10 v8" fill="url(#wall)"/>
  <rect x="84" y="112" width="28" height="118" fill="url(#wall)"/><rect x="188" y="112" width="28" height="118" fill="url(#wall)"/>
  <rect x="138" y="82" width="24" height="50" fill="url(#wall)"/>
  <path d="M80 114 L98 70 L116 114Z" fill="url(#roof)"/><path d="M184 114 L202 70 L220 114Z" fill="url(#roof)"/>
  <path d="M134 84 L150 36 L166 84Z" fill="url(#roof)"/>
  <path d="M150 36 V18" stroke="#e6c068" stroke-width="2"/><path d="M150 18 L166 23 L150 28Z" fill="#ff5a7a"/>
  <path d="M98 70 V58" stroke="#e6c068" stroke-width="2"/><path d="M98 58 L109 62 L98 66Z" fill="#5ad1ff"/>
  <path d="M202 70 V58" stroke="#e6c068" stroke-width="2"/><path d="M202 58 L213 62 L202 66Z" fill="#7dff9e"/>
  ${win(94, 135)}${win(94, 165)}${win(198, 135)}${win(198, 165)}${win(146, 98)}${win(124, 150)}${win(169, 150)}
  <path d="M136 230 V196 a14 14 0 0 1 28 0 V230Z" fill="#1a0510"/><path d="M140 230 V198 a10 10 0 0 1 20 0 V230Z" fill="#ffb84d" opacity=".55"/>
  <!-- lake + reflection -->
  <rect x="0" y="238" width="300" height="62" fill="url(#lake)"/>
  <rect x="140" y="244" width="20" height="40" fill="#ffd56b" opacity=".18"/>
  <ellipse cx="232" cy="262" rx="22" ry="4" fill="#fff3c9" opacity=".35"/><ellipse cx="232" cy="275" rx="14" ry="2.5" fill="#fff3c9" opacity=".2"/>
  <path d="M0 238 Q40 232 80 238 T160 238 T240 238 T300 238" stroke="#e6c068" stroke-opacity=".35" fill="none"/>
  <path d="M30 288 l6 -10 l6 10Z M260 290 l5 -9 l5 9Z" fill="#2a0b24"/></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export const ART = buildArt();
