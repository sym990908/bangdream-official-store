import fs from 'fs';
import path from 'path';

// Generates 100% BanG Dream! Girls Band Party! IP-authentic commercial visual assets
const OUT_DIR = path.resolve(__dirname, '../../client/public/assets');

const assets: Record<string, string> = {
  // HERO BANNER 1: MyGO!!!!! & BanG Dream! LIVEHOUSE Cerulean-Magenta Stage Banner (no text)
  'bd-banner-mygo.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 720" width="1600" height="720">
  <defs>
    <linearGradient id="mygoBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#171129"/>
      <stop offset="48%" stop-color="#1E2B54"/>
      <stop offset="100%" stop-color="#164E63"/>
    </linearGradient>
    <radialGradient id="spot1" cx="75%" cy="42%" r="42%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.55"/>
      <stop offset="50%" stop-color="#FF2E7E" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#171129" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ribbonPink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF2E7E"/>
      <stop offset="50%" stop-color="#FFB800"/>
      <stop offset="100%" stop-color="#33AAFF"/>
    </linearGradient>
    <linearGradient id="cardHolo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#E0F2FE"/>
      <stop offset="35%" stop-color="#38BDF8"/>
      <stop offset="70%" stop-color="#FF5C9D"/>
      <stop offset="100%" stop-color="#6366F1"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="720" fill="url(#mygoBg)"/>
  <rect width="1600" height="720" fill="url(#spot1)"/>
  <!-- Stage Light Beams -->
  <polygon points="1050,0 1320,0 980,720 760,720" fill="#38BDF8" opacity="0.09"/>
  <polygon points="1280,0 1560,0 1290,720 1080,720" fill="#FF2E7E" opacity="0.09"/>
  <!-- Dynamic diagonal BanG Dream! color stripes top-right & bottom-right -->
  <g transform="translate(1160,-60) rotate(24)" opacity="0.9">
    <rect x="0" y="0" width="520" height="22" rx="11" fill="#FF2E7E"/>
    <rect x="40" y="34" width="460" height="16" rx="8" fill="#FFB800"/>
    <rect x="80" y="62" width="420" height="14" rx="7" fill="#33AAFF"/>
  </g>
  <!-- Floating MyGO!!!!! Holographic Digital Collection Cards + Compass Motif -->
  <g transform="translate(920, 110)">
    <!-- Back left card -->
    <g transform="rotate(-14 140 220)">
      <rect x="20" y="40" width="220" height="330" rx="22" fill="#1E293B" stroke="#38BDF8" stroke-width="4"/>
      <rect x="34" y="54" width="192" height="240" rx="14" fill="#3388BB" opacity="0.55"/>
      <circle cx="130" cy="175" r="54" fill="none" stroke="#BAE6FD" stroke-width="4"/>
      <polygon points="130,126 144,175 130,224 116,175" fill="#FFFFFF"/>
    </g>
    <!-- Back right card -->
    <g transform="translate(230, 30) rotate(13 130 200)">
      <rect x="20" y="30" width="220" height="330" rx="22" fill="#241634" stroke="#FF5C9D" stroke-width="4"/>
      <rect x="34" y="44" width="192" height="240" rx="14" fill="#FF2E7E" opacity="0.45"/>
      <polygon points="130,105 148,150 196,154 159,184 170,230 130,205 90,230 101,184 64,154 112,150" fill="#FEF08A"/>
    </g>
    <!-- Center hero holographic card -->
    <g transform="translate(120, 15)">
      <rect x="0" y="0" width="250" height="370" rx="26" fill="#0F172A" stroke="url(#cardHolo)" stroke-width="6"/>
      <rect x="16" y="16" width="218" height="275" rx="18" fill="url(#cardHolo)" opacity="0.28"/>
      <!-- Glowing musical compass & star -->
      <circle cx="125" cy="152" r="76" fill="none" stroke="#E0F2FE" stroke-width="3" stroke-dasharray="10 6"/>
      <circle cx="125" cy="152" r="52" fill="#3388BB" opacity="0.5" stroke="#FFFFFF" stroke-width="2"/>
      <polygon points="125,86 141,136 192,152 141,168 125,218 109,168 58,152 109,136" fill="#FFFFFF"/>
      <circle cx="125" cy="152" r="14" fill="#FF2E7E"/>
      <!-- Audio waveform bar -->
      <g fill="#7DD3FC" opacity="0.9">
        <rect x="44" y="315" width="8" height="26" rx="4"/><rect x="60" y="305" width="8" height="36" rx="4"/>
        <rect x="76" y="318" width="8" height="23" rx="4"/><rect x="92" y="298" width="8" height="43" rx="4"/>
        <rect x="108" y="310" width="8" height="31" rx="4"/><rect x="124" y="302" width="8" height="39" rx="4"/>
        <rect x="140" y="314" width="8" height="27" rx="4"/><rect x="156" y="306" width="8" height="35" rx="4"/>
        <rect x="172" y="316" width="8" height="25" rx="4"/><rect x="188" y="308" width="8" height="33" rx="4"/>
      </g>
    </g>
    <!-- Floating sparkles & 8th notes -->
    <g fill="#FEF08A">
      <polygon points="48,30 55,48 73,55 55,62 48,80 41,62 23,55 41,48"/>
      <polygon points="485,390 491,405 506,411 491,417 485,432 479,417 464,411 479,405"/>
    </g>
  </g>
</svg>`,

  // HERO BANNER 2: Official CN Limited Goods (8 Vocalist Badges + Laser Tickets + Cassette Transit Card)
  'bd-banner-merch.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 720" width="1600" height="720">
  <defs>
    <linearGradient id="mBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#29122F"/>
      <stop offset="50%" stop-color="#4B164C"/>
      <stop offset="100%" stop-color="#1E2952"/>
    </linearGradient>
    <radialGradient id="mGlow" cx="74%" cy="50%" r="44%">
      <stop offset="0%" stop-color="#FF5C9D" stop-opacity="0.5"/>
      <stop offset="55%" stop-color="#3CD0B0" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#29122F" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="holoTicket" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF5C9D"/>
      <stop offset="35%" stop-color="#FDE047"/>
      <stop offset="70%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#A78BFA"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="720" fill="url(#mBg)"/>
  <rect width="1600" height="720" fill="url(#mGlow)"/>
  <!-- Rainbow ribbon sweeps -->
  <g transform="translate(1050,-30) rotate(22)" opacity="0.85">
    <rect x="0" y="0" width="580" height="20" rx="10" fill="#FF2E7E"/>
    <rect x="30" y="30" width="540" height="16" rx="8" fill="#3CD0B0"/>
    <rect x="60" y="56" width="500" height="14" rx="7" fill="#FFB800"/>
  </g>
  <!-- Studio Goods Composition on Right -->
  <g transform="translate(870, 95)">
    <!-- Holographic Laser Tickets fanned -->
    <g transform="translate(15, 220) rotate(-14)">
      <rect x="0" y="0" width="380" height="140" rx="16" fill="#1E1B4B" stroke="url(#holoTicket)" stroke-width="5"/>
      <rect x="16" y="16" width="348" height="108" rx="10" fill="url(#holoTicket)" opacity="0.25"/>
      <circle cx="72" cy="70" r="34" fill="#FFFFFF" opacity="0.9"/>
      <polygon points="72,46 80,64 98,66 84,78 88,96 72,86 56,96 60,78 46,66 64,64" fill="#FF2E7E"/>
      <rect x="128" y="42" width="160" height="16" rx="8" fill="#FFFFFF" opacity="0.85"/>
      <rect x="128" y="72" width="110" height="12" rx="6" fill="#BAE6FD" opacity="0.7"/>
      <line x1="312" y1="16" x2="312" y2="124" stroke="#FFFFFF" stroke-dasharray="6 5" stroke-width="2" opacity="0.6"/>
    </g>
    <!-- 8 Band Metallic Badges Ring Showcase -->
    <g transform="translate(275, 40)">
      <circle cx="150" cy="145" r="145" fill="#FFFFFF" opacity="0.08" stroke="#FFC2DC" stroke-width="2"/>
      <circle cx="150" cy="48" r="36" fill="#FF3B72" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="232" cy="95" r="36" fill="#3344AA" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="232" cy="195" r="36" fill="#3388BB" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="150" cy="242" r="36" fill="#E53344" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="68" cy="195" r="36" fill="#3CD0B0" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="68" cy="95" r="36" fill="#FFB800" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="150" cy="145" r="44" fill="#FF2E7E" stroke="#FEF08A" stroke-width="5"/>
      <polygon points="150,114 159,136 182,138 164,153 170,176 150,164 130,176 136,153 118,138 141,136" fill="#FFFFFF"/>
    </g>
    <!-- Cassette Acrylic Transit Card bottom right -->
    <g transform="translate(250, 340) rotate(6)">
      <rect x="0" y="0" width="270" height="162" rx="18" fill="#F8FAFC" opacity="0.94" stroke="#38BDF8" stroke-width="5"/>
      <rect x="18" y="18" width="234" height="86" rx="10" fill="url(#holoTicket)" opacity="0.72"/>
      <circle cx="84" cy="61" r="22" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <circle cx="186" cy="61" r="22" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <rect x="64" y="118" width="142" height="24" rx="6" fill="#1E293B" opacity="0.85"/>
    </g>
  </g>
</svg>`,

  // HERO BANNER 3: Poppin'Party 10th Anniversary & Direct Star Gems Top-Up
  'bd-banner-stars.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 720" width="1600" height="720">
  <defs>
    <linearGradient id="stBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#241028"/>
      <stop offset="52%" stop-color="#581C4C"/>
      <stop offset="100%" stop-color="#7C2D12"/>
    </linearGradient>
    <radialGradient id="stGlow" cx="72%" cy="48%" r="44%">
      <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.52"/>
      <stop offset="50%" stop-color="#FF2E7E" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#241028" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="starGemGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFFBEB"/>
      <stop offset="35%" stop-color="#FDE047"/>
      <stop offset="70%" stop-color="#FF2E7E"/>
      <stop offset="100%" stop-color="#BE185D"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="720" fill="url(#stBg)"/>
  <rect width="1600" height="720" fill="url(#stGlow)"/>
  <g transform="translate(1150, 355)">
    <circle cx="0" cy="0" r="230" fill="none" stroke="#FEF08A" stroke-width="3" stroke-dasharray="14 10" opacity="0.45"/>
    <circle cx="0" cy="0" r="175" fill="none" stroke="#FF5C9D" stroke-width="6" opacity="0.45"/>
    <!-- Big Hero BanG Dream! Star Gem -->
    <polygon points="0,-175 48,-58 175,-48 78,34 108,158 0,92 -108,158 -78,34 -175,-48 -48,-58" fill="url(#starGemGrad)" stroke="#FFFFFF" stroke-width="6"/>
    <polygon points="0,-130 30,-42 118,-35 50,22 72,108 0,62 -72,108 -50,22 -118,-35 -30,-42" fill="#FFFFFF" opacity="0.32"/>
    <!-- Satellite smaller stars -->
    <polygon points="-210,-120 -195,-85 -158,-80 -186,-56 -178,-18 -210,-38 -242,-18 -234,-56 -262,-80 -225,-85" fill="#38BDF8" stroke="#FFFFFF" stroke-width="3"/>
    <polygon points="215,95 228,124 260,128 236,148 242,180 215,163 188,180 194,148 170,128 202,124" fill="#FDE047" stroke="#FFFFFF" stroke-width="3"/>
  </g>
</svg>`,

  // PROD 1: Star Gems Direct Top-Up (星石)
  'bd-prod-stars.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p1bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FFF5F9"/>
      <stop offset="65%" stop-color="#FFE4F0"/>
      <stop offset="100%" stop-color="#FECDD3"/>
    </radialGradient>
    <linearGradient id="sg1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FEF9C3"/>
      <stop offset="35%" stop-color="#FF5C9D"/>
      <stop offset="100%" stop-color="#E11D48"/>
    </linearGradient>
    <linearGradient id="sg2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#E0F2FE"/>
      <stop offset="45%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p1bg)"/>
  <circle cx="400" cy="390" r="260" fill="#FF2E7E" opacity="0.12"/>
  <ellipse cx="400" cy="655" rx="210" ry="26" fill="#881337" opacity="0.14"/>
  <!-- Left blue star gem -->
  <g transform="translate(225, 455) rotate(-18)">
    <polygon points="0,-115 32,-38 115,-32 50,22 70,104 0,60 -70,104 -50,22 -115,-32 -32,-38" fill="url(#sg2)" stroke="#FFFFFF" stroke-width="5"/>
  </g>
  <!-- Right yellow star gem -->
  <g transform="translate(575, 470) rotate(20)">
    <polygon points="0,-105 30,-34 105,-28 46,20 64,95 0,55 -64,95 -46,20 -105,-28 -30,-34" fill="#FBBF24" stroke="#FFFFFF" stroke-width="5"/>
  </g>
  <!-- Main huge Star Gem -->
  <g transform="translate(400, 365)">
    <polygon points="0,-215 62,-72 215,-58 95,42 132,192 0,112 -132,192 -95,42 -215,-58 -62,-72" fill="url(#sg1)" stroke="#FFFFFF" stroke-width="7"/>
    <polygon points="0,-155 40,-50 140,-40 62,28 85,126 0,74 -85,126 -62,28 -140,-40 -40,-50" fill="#FFFFFF" opacity="0.34"/>
  </g>
  <g fill="#FFFFFF">
    <path d="M210,200 L220,228 L248,238 L220,248 L210,276 L200,248 L172,238 L200,228 Z"/>
    <path d="M605,215 L612,235 L632,242 L612,249 L605,269 L598,249 L578,242 L598,235 Z"/>
  </g>
</svg>`,

  // PROD 2: MyGO!!!!! Digital Collection Cards (良辰共此曲)
  'bd-prod-mygo-cards.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p2bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#F0F9FF"/>
      <stop offset="65%" stop-color="#E0F2FE"/>
      <stop offset="100%" stop-color="#BAE6FD"/>
    </radialGradient>
    <linearGradient id="mygoCard" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E3A8A"/>
      <stop offset="50%" stop-color="#3388BB"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDE047"/>
      <stop offset="50%" stop-color="#7DD3FC"/>
      <stop offset="100%" stop-color="#FF5C9D"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p2bg)"/>
  <ellipse cx="400" cy="680" rx="220" ry="26" fill="#0C4A6E" opacity="0.16"/>
  <!-- Left fan card -->
  <g transform="translate(175, 195) rotate(-14 140 210)">
    <rect x="0" y="0" width="270" height="410" rx="24" fill="#1E293B" stroke="#7DD3FC" stroke-width="5"/>
    <rect x="18" y="18" width="234" height="310" rx="14" fill="#38BDF8" opacity="0.32"/>
  </g>
  <!-- Right fan card -->
  <g transform="translate(360, 195) rotate(14 140 210)">
    <rect x="0" y="0" width="270" height="410" rx="24" fill="#2E1065" stroke="#FF5C9D" stroke-width="5"/>
    <rect x="18" y="18" width="234" height="310" rx="14" fill="#FF2E7E" opacity="0.32"/>
  </g>
  <!-- Center collector card -->
  <g transform="translate(255, 150)">
    <rect x="0" y="0" width="290" height="450" rx="28" fill="url(#mygoCard)" stroke="url(#foil)" stroke-width="7"/>
    <rect x="20" y="20" width="250" height="325" rx="18" fill="#0F172A" opacity="0.35" stroke="#BAE6FD" stroke-width="2"/>
    <!-- Compass & 5 stars (for the 5 MyGO!!!!! members) -->
    <circle cx="145" cy="175" r="82" fill="none" stroke="url(#foil)" stroke-width="4"/>
    <polygon points="145,105 162,158 215,175 162,192 145,245 128,192 75,175 128,158" fill="#FFFFFF"/>
    <circle cx="145" cy="175" r="16" fill="#3388BB"/>
    <g fill="#FEF08A">
      <circle cx="75" cy="395" r="10"/><circle cx="110" cy="395" r="10"/><circle cx="145" cy="395" r="10"/><circle cx="180" cy="395" r="10"/><circle cx="215" cy="395" r="10"/>
    </g>
  </g>
</svg>`,

  // PROD 3: Live Costume & Dress-Up Pack (限定演出服与装扮)
  'bd-prod-costume.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p3bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FDF4FF"/>
      <stop offset="65%" stop-color="#FAE8FF"/>
      <stop offset="100%" stop-color="#F5D0FE"/>
    </radialGradient>
    <linearGradient id="dress" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF2E7E"/>
      <stop offset="55%" stop-color="#EC4899"/>
      <stop offset="100%" stop-color="#7C3AED"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p3bg)"/>
  <circle cx="400" cy="385" r="245" fill="#EC4899" opacity="0.12"/>
  <ellipse cx="400" cy="675" rx="200" ry="26" fill="#701A75" opacity="0.15"/>
  <!-- Stylized idol stage dress & star ribbon -->
  <path d="M310,205 L490,205 L465,355 L335,355 Z" fill="url(#dress)" stroke="#FFFFFF" stroke-width="5"/>
  <path d="M335,355 L465,355 L615,610 Q400,660 185,610 Z" fill="url(#dress)" stroke="#FFFFFF" stroke-width="6"/>
  <path d="M235,545 Q400,595 565,545" fill="none" stroke="#FEF08A" stroke-width="8" stroke-dasharray="14 10"/>
  <!-- Ribbon bow at waist -->
  <path d="M400,350 L315,310 L325,390 Z M400,350 L485,310 L475,390 Z" fill="#FEF08A" stroke="#FF2E7E" stroke-width="4"/>
  <circle cx="400" cy="350" r="20" fill="#38BDF8" stroke="#FFFFFF" stroke-width="4"/>
  <!-- Floating guitar pick / crown emblem -->
  <polygon points="400,110 422,154 470,158 434,190 444,236 400,212 356,236 366,190 330,158 378,154" fill="#FDE047" stroke="#FFFFFF" stroke-width="4"/>
</svg>`,

  // PROD 4: Poppin'Party 10th Anniversary Bundle Chest (十周年纪念礼包)
  'bd-prod-popipa-bundle.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p4bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FFFBEB"/>
      <stop offset="65%" stop-color="#FFE4E6"/>
      <stop offset="100%" stop-color="#FECDD3"/>
    </radialGradient>
    <linearGradient id="boxPink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF2E7E"/>
      <stop offset="100%" stop-color="#BE123C"/>
    </linearGradient>
    <linearGradient id="goldRib" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="50%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#D97706"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p4bg)"/>
  <circle cx="400" cy="350" r="260" fill="#F59E0B" opacity="0.16"/>
  <ellipse cx="400" cy="660" rx="230" ry="28" fill="#881337" opacity="0.16"/>
  <!-- Gift box body -->
  <rect x="175" y="340" width="450" height="285" rx="28" fill="url(#boxPink)" stroke="#FFFFFF" stroke-width="6"/>
  <rect x="155" y="275" width="490" height="90" rx="22" fill="#FB7185" stroke="#FFFFFF" stroke-width="6"/>
  <!-- Gold Ribbons -->
  <rect x="366" y="275" width="68" height="350" fill="url(#goldRib)"/>
  <rect x="175" y="455" width="450" height="44" fill="url(#goldRib)"/>
  <!-- Bursting stars & gacha tickets on top -->
  <polygon points="400,105 432,182 515,190 452,242 470,322 400,278 330,322 348,242 285,190 368,182" fill="url(#goldRib)" stroke="#FFFFFF" stroke-width="5"/>
  <polygon points="240,175 256,210 294,214 265,238 273,274 240,254 207,274 215,238 186,214 224,210" fill="#38BDF8" stroke="#FFFFFF" stroke-width="3"/>
  <polygon points="565,165 580,198 616,202 588,225 596,260 565,241 534,260 542,225 514,202 550,198" fill="#3CD0B0" stroke="#FFFFFF" stroke-width="3"/>
</svg>`,

  // PROD 5: Monthly Live Pass Bundle (月度演出通行证)
  'bd-prod-pass.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p5bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#F0FDFA"/>
      <stop offset="65%" stop-color="#CCFBF1"/>
      <stop offset="100%" stop-color="#99F6E4"/>
    </radialGradient>
    <linearGradient id="passBody" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#241634"/>
      <stop offset="55%" stop-color="#4C1D95"/>
      <stop offset="100%" stop-color="#BE185D"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p5bg)"/>
  <ellipse cx="400" cy="665" rx="200" ry="26" fill="#115E59" opacity="0.16"/>
  <path d="M400,130 L615,220 L585,485 Q400,645 400,645 Q400,645 215,485 L185,220 Z" fill="url(#passBody)" stroke="#FDE047" stroke-width="14"/>
  <path d="M400,175 L575,250 L550,468 Q400,598 400,598 Q400,598 250,468 L225,250 Z" fill="none" stroke="#3CD0B0" stroke-width="4"/>
  <polygon points="400,245 436,342 540,348 458,412 486,512 400,455 314,512 342,412 260,348 364,342" fill="#FF2E7E" stroke="#FEF08A" stroke-width="5"/>
  <circle cx="400" cy="390" r="34" fill="#FEF08A"/>
</svg>`,

  // PROD 6: CN Limited S2 8-Vocalist Metallic Tin Badges (简中限定第二期 8主唱角色徽章/吧唧)
  'bd-prod-badges.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p6bg" cx="50%" cy="45%" r="65%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#FFF1F5"/>
      <stop offset="100%" stop-color="#FCE7F3"/>
    </radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.12"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p6bg)"/>
  <!-- 8 Glossy Metallic Badges arranged neatly in 3-2-3 studio flatlay matching Page 8 & 9 of PDF! -->
  <g stroke="#FFFFFF" stroke-width="6">
    <!-- Row 1: Popipa, Afterglow, PasuPare -->
    <g transform="translate(215, 200)"><circle r="86" fill="#FF3B72"/><circle r="70" fill="#FFF0F6" opacity="0.22"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#FFFFFF" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
    <g transform="translate(400, 175)"><circle r="86" fill="#E53344"/><circle r="70" fill="#FFFFFF" opacity="0.2"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#FEF08A" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
    <g transform="translate(585, 200)"><circle r="86" fill="#3CD0B0"/><circle r="70" fill="#FFFFFF" opacity="0.22"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#FFFFFF" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
    <!-- Row 2: Roselia, MyGO!!!!! (Center heroes) -->
    <g transform="translate(295, 405)"><circle r="96" fill="#3344AA"/><circle r="78" fill="#E0E7FF" opacity="0.2"/><polygon points="0,-46 14,-14 48,-12 22,12 30,45 0,26 -30,45 -22,12 -48,-12 -14,-14" fill="#A5B4FC" stroke="none"/><circle r="96" fill="url(#gloss)" stroke="none"/></g>
    <g transform="translate(505, 405)"><circle r="96" fill="#3388BB"/><circle r="78" fill="#E0F2FE" opacity="0.24"/><polygon points="0,-46 14,-14 48,-12 22,12 30,45 0,26 -30,45 -22,12 -48,-12 -14,-14" fill="#FFFFFF" stroke="none"/><circle r="96" fill="url(#gloss)" stroke="none"/></g>
    <!-- Row 3: HHW, Morfonica, RAS -->
    <g transform="translate(215, 610)"><circle r="86" fill="#FFB800"/><circle r="70" fill="#FFFFFF" opacity="0.22"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#FFFFFF" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
    <g transform="translate(400, 625)"><circle r="86" fill="#33AAFF"/><circle r="70" fill="#FFFFFF" opacity="0.22"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#E0F2FE" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
    <g transform="translate(585, 610)"><circle r="86" fill="#0F766E"/><circle r="70" fill="#5EEAD4" opacity="0.22"/><polygon points="0,-42 12,-12 44,-10 19,10 27,40 0,23 -27,40 -19,10 -44,-10 -12,-12" fill="#5EEAD4" stroke="none"/><circle r="86" fill="url(#gloss)" stroke="none"/></g>
  </g>
</svg>`,

  // PROD 7: Holographic Laser Tickets (角色纪念镭射票)
  'bd-prod-laser-ticket.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p7bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#F5F3FF"/>
      <stop offset="70%" stop-color="#EDE9FE"/>
      <stop offset="100%" stop-color="#DDD6FE"/>
    </radialGradient>
    <linearGradient id="tktHolo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF2E7E"/>
      <stop offset="33%" stop-color="#FDE047"/>
      <stop offset="66%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#8B5CF6"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p7bg)"/>
  <ellipse cx="400" cy="655" rx="250" ry="26" fill="#4C1D95" opacity="0.16"/>
  <!-- 3 Stacked Holographic Concert Laser Tickets -->
  <g transform="translate(115, 165) rotate(-8 285 90)">
    <rect x="0" y="0" width="570" height="175" rx="18" fill="#1E1B4B" stroke="url(#tktHolo)" stroke-width="6"/>
    <rect x="18" y="18" width="534" height="139" rx="12" fill="url(#tktHolo)" opacity="0.28"/>
    <circle cx="95" cy="88" r="44" fill="#FFFFFF" opacity="0.9"/>
    <polygon points="95,58 104,80 128,82 110,97 115,120 95,108 75,120 80,97 62,82 86,80" fill="#3344AA"/>
    <rect x="165" y="54" width="240" height="22" rx="10" fill="#FFFFFF" opacity="0.9"/>
    <rect x="165" y="92" width="160" height="14" rx="7" fill="#BAE6FD" opacity="0.75"/>
    <line x1="465" y1="18" x2="465" y2="157" stroke="#FFFFFF" stroke-dasharray="8 6" stroke-width="3" opacity="0.7"/>
  </g>
  <g transform="translate(115, 325) rotate(4 285 90)">
    <rect x="0" y="0" width="570" height="175" rx="18" fill="#0F172A" stroke="url(#tktHolo)" stroke-width="6"/>
    <rect x="18" y="18" width="534" height="139" rx="12" fill="url(#tktHolo)" opacity="0.34"/>
    <circle cx="95" cy="88" r="44" fill="#FFFFFF" opacity="0.95"/>
    <polygon points="95,58 104,80 128,82 110,97 115,120 95,108 75,120 80,97 62,82 86,80" fill="#3388BB"/>
    <rect x="165" y="54" width="240" height="22" rx="10" fill="#FFFFFF" opacity="0.92"/>
    <rect x="165" y="92" width="180" height="14" rx="7" fill="#FEF08A" opacity="0.85"/>
    <line x1="465" y1="18" x2="465" y2="157" stroke="#FFFFFF" stroke-dasharray="8 6" stroke-width="3" opacity="0.7"/>
  </g>
  <g transform="translate(115, 480) rotate(-3 285 90)">
    <rect x="0" y="0" width="570" height="175" rx="18" fill="#3B0764" stroke="url(#tktHolo)" stroke-width="6"/>
    <rect x="18" y="18" width="534" height="139" rx="12" fill="url(#tktHolo)" opacity="0.32"/>
    <circle cx="95" cy="88" r="44" fill="#FFFFFF" opacity="0.95"/>
    <polygon points="95,58 104,80 128,82 110,97 115,120 95,108 75,120 80,97 62,82 86,80" fill="#FF2E7E"/>
    <rect x="165" y="54" width="240" height="22" rx="10" fill="#FFFFFF" opacity="0.92"/>
    <rect x="165" y="92" width="150" height="14" rx="7" fill="#FBCFE8" opacity="0.85"/>
    <line x1="465" y1="18" x2="465" y2="157" stroke="#FFFFFF" stroke-dasharray="8 6" stroke-width="3" opacity="0.7"/>
  </g>
</svg>`,

  // PROD 8: 5.5th Anniversary Cassette-Style Acrylic Transit Card (磁带风镭射流麻亚克力交通卡 — PDF Page 12!)
  'bd-prod-transit-card.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p8bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FFF5F9"/>
      <stop offset="65%" stop-color="#FCE7F3"/>
      <stop offset="100%" stop-color="#E0F2FE"/>
    </radialGradient>
    <linearGradient id="cassettePink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF5C9D"/>
      <stop offset="50%" stop-color="#F472B6"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
    <linearGradient id="cassetteBlue" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3388BB"/>
      <stop offset="50%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#A78BFA"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p8bg)"/>
  <ellipse cx="400" cy="670" rx="230" ry="26" fill="#831843" opacity="0.14"/>
  <!-- Top cassette transit card (Popipa Pink) -->
  <g transform="translate(155, 145) rotate(-7)">
    <circle cx="485" cy="36" r="24" fill="none" stroke="#CBD5E1" stroke-width="7"/>
    <rect x="0" y="0" width="460" height="275" rx="26" fill="#FFFFFF" opacity="0.92" stroke="#FF5C9D" stroke-width="8"/>
    <rect x="26" y="26" width="408" height="150" rx="16" fill="url(#cassettePink)" opacity="0.88"/>
    <circle cx="145" cy="102" r="36" fill="#FFFFFF" stroke="#FF2E7E" stroke-width="5"/>
    <circle cx="315" cy="102" r="36" fill="#FFFFFF" stroke="#FF2E7E" stroke-width="5"/>
    <rect x="195" y="88" width="70" height="28" rx="8" fill="#FFFFFF" opacity="0.85"/>
    <rect x="95" y="200" width="270" height="44" rx="12" fill="#FFF0F6" stroke="#FFC2DC" stroke-width="3"/>
    <circle cx="135" cy="222" r="10" fill="#FF2E7E"/><circle cx="325" cy="222" r="10" fill="#38BDF8"/>
  </g>
  <!-- Bottom cassette transit card (MyGO!!!!! Blue) -->
  <g transform="translate(195, 390) rotate(5)">
    <circle cx="485" cy="36" r="24" fill="none" stroke="#CBD5E1" stroke-width="7"/>
    <rect x="0" y="0" width="460" height="275" rx="26" fill="#FFFFFF" opacity="0.94" stroke="#3388BB" stroke-width="8"/>
    <rect x="26" y="26" width="408" height="150" rx="16" fill="url(#cassetteBlue)" opacity="0.88"/>
    <circle cx="145" cy="102" r="36" fill="#FFFFFF" stroke="#1D4ED8" stroke-width="5"/>
    <circle cx="315" cy="102" r="36" fill="#FFFFFF" stroke="#1D4ED8" stroke-width="5"/>
    <rect x="195" y="88" width="70" height="28" rx="8" fill="#FFFFFF" opacity="0.85"/>
    <rect x="95" y="200" width="270" height="44" rx="12" fill="#F0F9FF" stroke="#BAE6FD" stroke-width="3"/>
    <circle cx="135" cy="222" r="10" fill="#3388BB"/><circle cx="325" cy="222" r="10" fill="#F59E0B"/>
  </g>
</svg>`,

  // PROD 9: All-Band Large Deskmat & Acrylic Magnet Set (全员桌垫 & 亚克力冰箱贴 — PDF Page 9!)
  'bd-prod-deskmat.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p9bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#E2E8F0"/>
    </radialGradient>
    <linearGradient id="matArt" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#241634"/>
      <stop offset="35%" stop-color="#FF2E7E"/>
      <stop offset="70%" stop-color="#3388BB"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p9bg)"/>
  <ellipse cx="400" cy="560" rx="310" ry="34" fill="#1E1B4B" opacity="0.14"/>
  <!-- Large stitched deskmat -->
  <rect x="85" y="195" width="630" height="335" rx="22" fill="url(#matArt)" stroke="#FFFFFF" stroke-width="8"/>
  <!-- 8 Vertical Band Accent Stripes across deskmat -->
  <g opacity="0.82">
    <rect x="115" y="225" width="62" height="275" rx="12" fill="#FF3B72"/>
    <rect x="188" y="225" width="62" height="275" rx="12" fill="#E53344"/>
    <rect x="261" y="225" width="62" height="275" rx="12" fill="#3CD0B0"/>
    <rect x="334" y="225" width="62" height="275" rx="12" fill="#3344AA"/>
    <rect x="407" y="225" width="62" height="275" rx="12" fill="#FFB800"/>
    <rect x="480" y="225" width="62" height="275" rx="12" fill="#33AAFF"/>
    <rect x="553" y="225" width="62" height="275" rx="12" fill="#3388BB"/>
    <rect x="626" y="225" width="62" height="275" rx="12" fill="#881144"/>
  </g>
  <!-- Center sparkling star overlay -->
  <polygon points="400,285 424,344 488,348 438,388 454,450 400,415 346,450 362,388 312,348 376,344" fill="#FFFFFF" opacity="0.95"/>
  <!-- Bonus Acrylic Magnets below -->
  <g transform="translate(215, 565)">
    <rect x="0" y="0" width="90" height="115" rx="12" fill="#FFFFFF" stroke="#FF2E7E" stroke-width="4"/>
    <rect x="12" y="12" width="66" height="72" rx="8" fill="#FFE0ED"/>
    <rect x="140" y="0" width="90" height="115" rx="12" fill="#FFFFFF" stroke="#3388BB" stroke-width="4"/>
    <rect x="152" y="12" width="66" height="72" rx="8" fill="#E0F2FE"/>
    <rect x="280" y="0" width="90" height="115" rx="12" fill="#FFFFFF" stroke="#3344AA" stroke-width="4"/>
    <rect x="292" y="12" width="66" height="72" rx="8" fill="#E0E7FF"/>
  </g>
</svg>`,

  // PROD 10: Roselia & MyGO!!!!! Shanghai LIVE Penlight & Acrylic Card (上海公演纪念应援棒)
  'bd-prod-penlight.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p10bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#EEF2FF"/>
      <stop offset="65%" stop-color="#E0E7FF"/>
      <stop offset="100%" stop-color="#C7D2FE"/>
    </radialGradient>
    <linearGradient id="roseBeam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#C7D2FE"/>
      <stop offset="45%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
    <linearGradient id="mygoBeam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#E0F2FE"/>
      <stop offset="45%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#0369A1"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p10bg)"/>
  <circle cx="315" cy="300" r="160" fill="#4F46E5" opacity="0.16"/>
  <circle cx="485" cy="300" r="160" fill="#38BDF8" opacity="0.18"/>
  <!-- Crossed LIVE Concert Penlights (Roselia Indigo & MyGO!!!!! Cerulean) -->
  <g transform="translate(360, 415) rotate(-22)">
    <rect x="-34" y="-265" width="68" height="310" rx="34" fill="url(#roseBeam)" stroke="#FFFFFF" stroke-width="5"/>
    <rect x="-24" y="45" width="48" height="215" rx="14" fill="#1E293B" stroke="#CBD5E1" stroke-width="4"/>
    <circle cx="0" cy="115" r="12" fill="#818CF8"/>
    <polygon points="0,-165 14,-130 50,-126 22,-102 30,-68 0,-86 -30,-68 -22,-102 -50,-126 -14,-130" fill="#FFFFFF" opacity="0.9"/>
  </g>
  <g transform="translate(445, 415) rotate(22)">
    <rect x="-34" y="-265" width="68" height="310" rx="34" fill="url(#mygoBeam)" stroke="#FFFFFF" stroke-width="5"/>
    <rect x="-24" y="45" width="48" height="215" rx="14" fill="#F8FAFC" stroke="#94A3B8" stroke-width="4"/>
    <circle cx="0" cy="115" r="12" fill="#38BDF8"/>
    <polygon points="0,-165 14,-130 50,-126 22,-102 30,-68 0,-86 -30,-68 -22,-102 -50,-126 -14,-130" fill="#FFFFFF" opacity="0.9"/>
  </g>
</svg>`,

  // PROD 11: Monthly Star Pass CDK Card
  'bd-prod-cdk-month.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p11bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FFF0F6"/>
      <stop offset="65%" stop-color="#FCE7F3"/>
      <stop offset="100%" stop-color="#FBCFE8"/>
    </radialGradient>
    <linearGradient id="cdkCard1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF2E7E"/>
      <stop offset="55%" stop-color="#9333EA"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p11bg)"/>
  <ellipse cx="400" cy="615" rx="240" ry="28" fill="#831843" opacity="0.15"/>
  <g transform="translate(125, 225) rotate(-7 275 170)">
    <rect x="0" y="0" width="550" height="340" rx="28" fill="url(#cdkCard1)" stroke="#FFFFFF" stroke-width="7"/>
    <circle cx="455" cy="90" r="95" fill="#FFFFFF" opacity="0.16"/>
    <rect x="48" y="52" width="76" height="54" rx="12" fill="#FEF08A"/>
    <rect x="48" y="152" width="290" height="18" rx="9" fill="#FFFFFF" opacity="0.9"/>
    <rect x="48" y="188" width="185" height="14" rx="7" fill="#FDE68A" opacity="0.75"/>
    <rect x="48" y="252" width="220" height="38" rx="10" fill="#1A1025" opacity="0.45" stroke="#FFFFFF" stroke-width="2"/>
    <polygon points="445,190 462,232 508,236 473,265 483,310 445,286 407,310 417,265 382,236 428,232" fill="#FEF08A"/>
  </g>
</svg>`,

  // PROD 12: LIVEHOUSE Black-Gold VIP Gift Card CDK
  'bd-prod-cdk-vip.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="p12bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#FAF5FF"/>
      <stop offset="65%" stop-color="#F3E8FF"/>
      <stop offset="100%" stop-color="#E9D5FF"/>
    </radialGradient>
    <linearGradient id="vipBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1A1025"/>
      <stop offset="55%" stop-color="#3B0764"/>
      <stop offset="100%" stop-color="#09090B"/>
    </linearGradient>
    <linearGradient id="vipGold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="50%" stop-color="#FF5C9D"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#p12bg)"/>
  <ellipse cx="400" cy="615" rx="240" ry="28" fill="#3B0764" opacity="0.18"/>
  <g transform="translate(125, 225) rotate(6 275 170)">
    <rect x="0" y="0" width="550" height="340" rx="28" fill="url(#vipBg)" stroke="url(#vipGold)" stroke-width="7"/>
    <path d="M0,225 L550,95 L550,150 L0,280 Z" fill="url(#vipGold)" opacity="0.18"/>
    <rect x="48" y="52" width="76" height="54" rx="12" fill="url(#vipGold)"/>
    <rect x="48" y="152" width="270" height="18" rx="9" fill="#FEF08A" opacity="0.92"/>
    <rect x="48" y="188" width="175" height="14" rx="7" fill="#FBCFE8" opacity="0.7"/>
    <polygon points="450,175 470,224 522,228 482,262 494,312 450,285 406,312 418,262 378,228 430,224" fill="url(#vipGold)"/>
  </g>
</svg>`,
};

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove legacy non-BanG Dream! sci-fi assets so zero off-IP imagery remains
for (const existing of fs.readdirSync(OUT_DIR)) {
  if (!existing.startsWith('bd-')) {
    try { fs.unlinkSync(path.join(OUT_DIR, existing)); } catch {}
  }
}

for (const [filename, svg] of Object.entries(assets)) {
  fs.writeFileSync(path.join(OUT_DIR, filename), svg, 'utf8');
}
console.log(`Generated ${Object.keys(assets).length} BanG Dream! IP visual assets in ${OUT_DIR}`);
