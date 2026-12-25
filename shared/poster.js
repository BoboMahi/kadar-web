// Crta poster serije kao SVG. Isti kod koriste aplikacija i admin panel.
export const MOTIFS = ['tower', 'sea', 'windows', 'road', 'house', 'door', 'planet', 'eye', 'rays', 'cup', 'rails', 'forest'];

const HEX = /^#[0-9a-f]{6}$/i;
const safe = (c, fallback) => (HEX.test(c || '') ? c : fallback);

// Svaki motiv crta na plohi 300 x 400; a = tamna, b = srednja, c = svijetla boja.
const draw = {
  tower: (a, b, c) => `<circle cx="205" cy="120" r="62" fill="${c}"/><circle cx="228" cy="106" r="54" fill="${b}"/>
    <path d="M0 300 70 235 130 290 210 220 300 295V400H0Z" fill="${a}" opacity=".55"/>
    <path d="M92 400V190h-12v-26h14v12h14v-12h16v12h14v-12h14v26h-12v210Z" fill="${a}"/><path d="M109 235q7-14 14 0v24h-14Z" fill="${c}"/>`,
  sea: (a, b, c) => `<circle cx="150" cy="180" r="78" fill="${c}"/><path d="M0 200q38-16 75 0t75 0 75 0 75 0V400H0Z" fill="${a}" opacity=".5"/>
    <path d="M0 235q38-16 75 0t75 0 75 0 75 0V400H0Z" fill="${a}" opacity=".7"/><path d="M168 226V120l52 92Zm-8 0v-82l-38 74Z" fill="#fff" opacity=".92"/><path d="M108 230h124l-22 24h-80Z" fill="${a}"/>`,
  windows: (a, b, c) => { let s = `<path d="M40 60h220v340H40Z" fill="${a}"/>`; for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) s += `<rect x="${62 + x * 47}" y="${84 + y * 58}" width="32" height="40" rx="3" fill="${[1, 6, 7, 10, 12, 17].includes(y * 4 + x) ? c : b}" opacity="${[1, 6, 7, 10, 12, 17].includes(y * 4 + x) ? 1 : .45}"/>`; return s + `<circle cx="173" cy="156" r="8" fill="${a}"/><path d="M160 182q13-24 26 0Z" fill="${a}"/>`; },
  road: (a, b, c) => `<circle cx="150" cy="150" r="55" fill="${c}"/><path d="M0 190H300V400H0Z" fill="${a}" opacity=".6"/><path d="M138 190h24L300 400H0Z" fill="${a}"/>
    <path d="M148 200h4l3 30h-10Zm-5 50h14l5 45h-24Zm-9 70h32l8 80h-48Z" fill="${c}"/><path d="M0 70h110M190 95h110M30 115h60M215 60h70" stroke="${c}" stroke-width="5" opacity=".5"/>`,
  house: (a, b, c) => `<circle cx="70" cy="90" r="34" fill="${c}" opacity=".8"/><path d="M0 290q150-90 300 0V400H0Z" fill="${a}"/><path d="M95 255v-90l60-48 60 48v90Z" fill="${a}"/>
    <path d="M182 128V98h16v44Z" fill="${a}"/><path d="M118 180h24v28h-24Zm50 0h24v28h-24Z" fill="${c}"/><path d="M240 262V190m0 24 18-20m-18 34-16-16" stroke="${a}" stroke-width="6" fill="none"/>`,
  door: (a, b, c) => `<path d="M0 0H300V400H0Z" fill="${a}" opacity=".75"/><path d="M105 80h90v210h-90Z" fill="${c}"/><path d="M105 290h90l70 110H35Z" fill="${c}" opacity=".35"/>
    <path d="M105 80 160 100v210l-55-20Z" fill="${a}"/><circle cx="150" cy="205" r="4" fill="${c}"/><path d="M172 290v-62q-6-20 6-22 12 2 6 22v62Z" fill="${a}"/>`,
  planet: (a, b, c) => { let s = ''; for (let i = 0; i < 34; i++) s += `<circle cx="${(i * 83) % 300}" cy="${(i * 137) % 390}" r="${1 + (i % 3) * .7}" fill="#fff" opacity="${.35 + (i % 4) * .15}"/>`; return s + `<circle cx="150" cy="170" r="74" fill="${c}"/><path d="M80 146a74 74 0 0 0 140 48 90 90 0 0 1-140-48Z" fill="${a}" opacity=".35"/><ellipse cx="150" cy="170" rx="128" ry="26" fill="none" stroke="${a}" stroke-width="9" transform="rotate(-18 150 170)"/><path d="M90 128a74 74 0 0 1 132 26Z" fill="${c}"/>`; },
  eye: (a, b, c) => `<path d="M20 175q130-125 260 0-130 125-260 0Z" fill="${c}"/><circle cx="150" cy="175" r="56" fill="${a}"/><circle cx="150" cy="175" r="34" fill="${b}"/><circle cx="150" cy="175" r="15" fill="${a}"/><circle cx="164" cy="158" r="8" fill="#fff"/><path d="M150 60v28M80 76l14 26M220 76l-14 26" stroke="${c}" stroke-width="7"/>`,
  rays: (a, b, c) => { let s = ''; for (let i = 0; i < 12; i++) s += `<path d="M150 175 110-190h80Z" fill="${c}" opacity=".32" transform="rotate(${i * 30} 150 175)"/>`; return s + `<circle cx="150" cy="175" r="58" fill="${c}"/><path d="M62 300q20-90 88-92 10-38 48-38l-10 16 34 8-30 16q8 62-52 74 46 8 82-14-22 62-92 62-46 0-68-32Z" fill="${a}"/><circle cx="184" cy="194" r="4" fill="${c}"/>`; },
  cup: (a, b, c) => `<circle cx="150" cy="190" r="118" fill="${a}" opacity=".35"/><path d="M85 185h120v50q0 50-60 50t-60-50Z" fill="${c}"/><path d="M205 200q38-4 34 24t-40 26" fill="none" stroke="${c}" stroke-width="12"/><path d="M65 296h160" stroke="${c}" stroke-width="10"/><path d="M120 165q-16-22 0-42t0-42M165 165q-16-22 0-42t0-42" fill="none" stroke="#fff" stroke-width="7" opacity=".7"/>`,
  rails: (a, b, c) => `<path d="M0 0H300V230H0Z" fill="${b}"/><path d="M0 230H300V400H0Z" fill="${a}"/><path d="M95 95q0-25 25-25h60q25 0 25 25v150H95Z" fill="${a}"/><path d="M110 105h80v55h-80Z" fill="${c}"/><circle cx="118" cy="205" r="9" fill="${c}"/><circle cx="182" cy="205" r="9" fill="${c}"/><path d="M130 245 60 400M170 245l70 155M118 275h64M103 310h94M84 352h132" stroke="${c}" stroke-width="6" opacity=".7"/><path d="M118 214 60 300M182 214l58 86" stroke="${c}" stroke-width="16" opacity=".16"/>`,
  forest: (a, b, c) => { let s = `<circle cx="150" cy="130" r="58" fill="${c}"/>`; [[30, 210, .45], [95, 185, .45], [215, 190, .45], [275, 215, .45], [0, 260, 1], [62, 240, 1], [235, 235, 1], [300, 262, 1]].forEach(([x, y, o]) => { s += `<path d="M${x} ${y - 90} ${x + 44} ${y + 20}h-24l34 90H${x - 54}l34-90h-24Z" fill="${a}" opacity="${o}"/>`; }); return s + `<path d="M150 235q14 14 6 32l18 60h-48l18-60q-8-18 6-32Z" fill="${c}"/>`; },
};

export function posterSvg({ motif, c1, c2, c3 }, wide = false) {
  const a = safe(c1, '#14323a'), b = safe(c2, '#2f7f86'), c = safe(c3, '#ffd23f');
  const art = (draw[motif] || draw.planet)(a, b, c);
  const shade = (x2, y2, from, to) => `<defs><linearGradient id="s" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="${from}" stop-color="#08161a" stop-opacity="${x2 ? .92 : 0}"/><stop offset="${to}" stop-color="#08161a" stop-opacity="${x2 ? 0 : .9}"/></linearGradient></defs>`;
  // Siroka verzija stavlja isti crtez desno, a naslov ostaje citljiv lijevo.
  return wide
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice"><rect width="800" height="400" fill="${b}"/><svg x="440" y="0" width="300" height="400" viewBox="0 0 300 400">${art}</svg>${shade(1, 0, 0.1, 0.72)}<rect width="800" height="400" fill="url(#s)"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice"><rect width="300" height="400" fill="${b}"/>${art}${shade(0, 1, 0.25, 0.8)}<rect width="300" height="400" fill="url(#s)"/></svg>`;
}
