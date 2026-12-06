import type { ImageStudioStyleId } from '../types/index.ts';

export type VisualAspectRatio = '1:1' | '16:9' | '9:16' | '4:3';

export function resolveSvgDimensionsForAspectRatio(aspectRatio: VisualAspectRatio): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    default:
      return { width: 1024, height: 1024 };
  }
}

export function sanitizeAndNormalizeVisualSvg(
  svgRaw: string,
  aspectRatio: VisualAspectRatio = '1:1'
): string {
  if (typeof svgRaw !== 'string') return '';
  let cleaned = svgRaw
    .trim()
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = cleaned.search(/<svg\b/i);
  const endIdx = cleaned.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return '';
  }
  cleaned = cleaned.slice(startIdx, endIdx + 6);

  // Strip dangerous script/foreignObject/event-handler attributes & javascript: URIs
  cleaned = cleaned
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  const dims = resolveSvgDimensionsForAspectRatio(aspectRatio);
  if (!/xmlns\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, `<svg viewBox="0 0 ${dims.width} ${dims.height}"`);
  }

  return cleaned;
}

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getStylePalette(style: ImageStudioStyleId): {
  bg1: string;
  bg2: string;
  accent: string;
  secondary: string;
  ink: string;
  cardBg: string;
} {
  switch (style) {
    case 'cinematic':
      return {
        bg1: '#090b18',
        bg2: '#1f163b',
        accent: '#f59e0b',
        secondary: '#38bdf8',
        ink: '#f8fafc',
        cardBg: 'rgba(15, 23, 42, 0.72)',
      };
    case '3d':
    case '3d_render':
      return {
        bg1: '#0b1426',
        bg2: '#162c4e',
        accent: '#6366f1',
        secondary: '#22d3ee',
        ink: '#f8fafc',
        cardBg: 'rgba(15, 23, 42, 0.74)',
      };
    case 'artistic':
    case 'watercolor':
      return {
        bg1: '#1d102b',
        bg2: '#431a4b',
        accent: '#f472b6',
        secondary: '#fbbf24',
        ink: '#fff1f2',
        cardBg: 'rgba(30, 12, 46, 0.7)',
      };
    case 'cartoon':
    case 'anime':
      return {
        bg1: '#0d1b3e',
        bg2: '#1a3a6c',
        accent: '#fb923c',
        secondary: '#4ade80',
        ink: '#ffffff',
        cardBg: 'rgba(15, 23, 42, 0.75)',
      };
    case 'educational':
    default:
      return {
        bg1: '#081226',
        bg2: '#132a4f',
        accent: '#38bdf8',
        secondary: '#34d399',
        ink: '#f8fafc',
        cardBg: 'rgba(9, 17, 36, 0.78)',
      };
  }
}

/**
 * Generates a rich, topic-aware local SVG educational/illustrative artwork
 * cleanly rasterizable to PNG or JPG without billing or network dependency.
 */
export function buildProceduralEducationalSvg(params: {
  prompt: string;
  style?: ImageStudioStyleId;
  aspectRatio?: VisualAspectRatio;
}): string {
  const aspectRatio = params.aspectRatio || '1:1';
  const style = params.style || 'educational';
  const { width, height } = resolveSvgDimensionsForAspectRatio(aspectRatio);
  const pal = getStylePalette(style);
  const cleanPrompt = (params.prompt || 'Educational Visual Diagram').trim();
  const lower = cleanPrompt.toLowerCase();
  const cx = Math.round(width / 2);
  const cy = Math.round(height * 0.52);
  const scale = Math.min(width, height) / 720;

  let centerIllustration = '';

  if (/volcan|magma|lava|tectonic|earth|crust/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <ellipse cx="0" cy="145" rx="230" ry="38" fill="#451a03" opacity="0.7"/>
        <path d="M-210,145 L-58,-95 L-18,-95 L18,-95 L58,-95 L210,145 Z" fill="#475569" stroke="#94a3b8" stroke-width="3"/>
        <path d="M-135,145 L-34,-20 L34,-20 L135,145 Z" fill="#7c2d12" opacity="0.65"/>
        <path d="M-22,145 L-14,-95 L14,-95 L22,145 Z" fill="url(#lavaGrad)"/>
        <ellipse cx="0" cy="135" rx="85" ry="26" fill="url(#lavaGrad)"/>
        <path d="M-18,-95 Q-55,-165 -95,-190 Q-30,-170 0,-215 Q35,-175 95,-185 Q45,-145 18,-95 Z" fill="#fb923c" opacity="0.88"/>
        <circle cx="-48" cy="-168" r="14" fill="#cbd5e1" opacity="0.65"/>
        <circle cx="52" cy="-175" r="18" fill="#cbd5e1" opacity="0.55"/>
        <circle cx="0" cy="-210" r="24" fill="#e2e8f0" opacity="0.5"/>
        <g font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#fde68a">
          <text x="115" y="-120">Ash Plume</text>
          <line x1="55" y1="-155" x2="108" y2="-125" stroke="#fde68a" stroke-width="2"/>
          <text x="130" y="35">Crust Layers</text>
          <line x1="95" y1="30" x2="124" y2="30" stroke="#38bdf8" stroke-width="2"/>
          <text x="-215" y="110">Magma Chamber</text>
          <line x1="-88" y1="125" x2="-115" y2="114" stroke="#fb923c" stroke-width="2"/>
        </g>
      </g>`;
  } else if (/cell|mitochondr|organelle|bio|nucleus|chloroplast/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <rect x="-210" y="-145" width="420" height="290" rx="56" fill="#065f46" stroke="#34d399" stroke-width="8"/>
        <rect x="-190" y="-125" width="380" height="250" rx="44" fill="#047857" stroke="#6ee7b7" stroke-width="3"/>
        <circle cx="-65" cy="-12" r="58" fill="#4f46e5" stroke="#a5b4fc" stroke-width="4"/>
        <circle cx="-75" cy="-20" r="20" fill="#818cf8"/>
        <ellipse cx="90" cy="22" rx="68" ry="44" fill="#0284c7" stroke="#7dd3fc" stroke-width="3"/>
        <ellipse cx="72" cy="-70" rx="44" ry="22" fill="#d97706" stroke="#fcd34d" stroke-width="3"/>
        <ellipse cx="-110" cy="76" rx="38" ry="20" fill="#16a34a" stroke="#86efac" stroke-width="3"/>
        <g font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#f8fafc">
          <text x="-200" y="-160">Cell Wall &amp; Membrane</text>
          <text x="-95" y="65">Nucleus</text>
          <text x="56" y="88">Vacuole</text>
          <text x="38" y="-102">Mitochondria</text>
        </g>
      </g>`;
  } else if (/atom|electron|proton|neutron|orbit|quantum/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <ellipse cx="0" cy="0" rx="195" ry="70" fill="none" stroke="${pal.secondary}" stroke-width="3" transform="rotate(30)"/>
        <ellipse cx="0" cy="0" rx="195" ry="70" fill="none" stroke="${pal.accent}" stroke-width="3" transform="rotate(-30)"/>
        <ellipse cx="0" cy="0" rx="195" ry="70" fill="none" stroke="#c084fc" stroke-width="3" transform="rotate(90)"/>
        <circle cx="0" cy="0" r="34" fill="#f59e0b" stroke="#fef08a" stroke-width="4"/>
        <circle cx="-12" cy="-8" r="10" fill="#ef4444"/>
        <circle cx="12" cy="8" r="10" fill="#38bdf8"/>
        <circle cx="8" cy="-12" r="9" fill="#ef4444"/>
        <circle cx="168" cy="40" r="11" fill="#22d3ee"/>
        <circle cx="-168" cy="-40" r="11" fill="#22d3ee"/>
        <circle cx="0" cy="-194" r="11" fill="#a78bfa"/>
        <text x="0" y="232" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="700" fill="#e2e8f0">Atomic Orbitals &amp; Nucleus Structure</text>
      </g>`;
  } else if (/solar|planet|sun|space|orbit|galaxy|rocket/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <circle cx="-135" cy="0" r="64" fill="#f59e0b" stroke="#fde047" stroke-width="5"/>
        <circle cx="-135" cy="0" r="82" fill="none" stroke="#fde047" stroke-opacity="0.35" stroke-width="4"/>
        <ellipse cx="-20" cy="0" rx="185" ry="85" fill="none" stroke="#38bdf8" stroke-dasharray="6 6" stroke-width="2"/>
        <ellipse cx="10" cy="0" rx="255" ry="122" fill="none" stroke="#818cf8" stroke-dasharray="6 6" stroke-width="2"/>
        <circle cx="105" cy="-64" r="18" fill="#38bdf8" stroke="#bae6fd" stroke-width="2"/>
        <circle cx="215" cy="68" r="26" fill="#c084fc" stroke="#e9d5ff" stroke-width="2"/>
        <ellipse cx="215" cy="68" rx="44" ry="12" fill="none" stroke="#fde68a" stroke-width="3" transform="rotate(-18 215 68)"/>
      </g>`;
  } else if (/prism|refract|optic|light|lens|ray|spectrum|rainbow/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <polygon points="0,-135 135,105 -135,105" fill="rgba(186,230,253,0.18)" stroke="#7dd3fc" stroke-width="4"/>
        <line x1="-260" y1="30" x2="-60" y2="-18" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
        <line x1="-60" y1="-18" x2="48" y2="-10" stroke="#e0f2fe" stroke-width="4" opacity="0.75"/>
        <line x1="48" y1="-10" x2="265" y2="-52" stroke="#ef4444" stroke-width="5"/>
        <line x1="53" y1="-2" x2="265" y2="-22" stroke="#f97316" stroke-width="5"/>
        <line x1="58" y1="6" x2="265" y2="8" stroke="#eab308" stroke-width="5"/>
        <line x1="63" y1="14" x2="265" y2="38" stroke="#22c55e" stroke-width="5"/>
        <line x1="68" y1="22" x2="265" y2="68" stroke="#3b82f6" stroke-width="5"/>
        <line x1="73" y1="30" x2="265" y2="98" stroke="#a855f7" stroke-width="5"/>
        <text x="-215" y="-5" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#f8fafc">Incident Beam</text>
        <text x="0" y="145" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#7dd3fc">Glass Prism (Dispersion)</text>
      </g>`;
  } else if (/circuit|ohm|resistor|volt|electric|current|battery|magnet|motor/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <rect x="-185" y="-110" width="370" height="220" rx="18" fill="none" stroke="#38bdf8" stroke-width="5"/>
        <rect x="-206" y="-42" width="42" height="84" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="3"/>
        <line x1="-194" y1="-15" x2="-176" y2="-15" stroke="#fbbf24" stroke-width="4"/>
        <line x1="-190" y1="15" x2="-180" y2="15" stroke="#38bdf8" stroke-width="4"/>
        <path d="M-70,-110 L-50,-130 L-30,-90 L-10,-130 L10,-90 L30,-130 L50,-110" fill="none" stroke="#34d399" stroke-width="5" stroke-linejoin="round"/>
        <circle cx="0" cy="110" r="30" fill="#0f172a" stroke="#f59e0b" stroke-width="4"/>
        <text x="0" y="117" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="800" fill="#fde047">A</text>
        <text x="0" y="-145" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#34d399">Resistor R (V = I × R)</text>
        <text x="-215" y="70" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#fbbf24">DC Source</text>
      </g>`;
  } else if (/chem|reaction|acid|base|molecul|water|h2o|carbon|bond|flask|beaker/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <path d="M-40,-130 L40,-130 L40,-60 L130,95 Q142,118 116,126 L-116,126 Q-142,118 -130,95 L-40,-60 Z" fill="rgba(56,189,248,0.16)" stroke="#7dd3fc" stroke-width="5"/>
        <path d="M-92,34 Q0,18 92,34 L120,96 Q128,112 108,118 L-108,118 Q-128,112 -120,96 Z" fill="${pal.accent}" opacity="0.58"/>
        <circle cx="-35" cy="72" r="10" fill="#e0f2fe" opacity="0.75"/>
        <circle cx="24" cy="54" r="13" fill="#e0f2fe" opacity="0.65"/>
        <circle cx="8" cy="12" r="8" fill="#bae6fd" opacity="0.7"/>
        <circle cx="-180" cy="-35" r="28" fill="#4f46e5" stroke="#a5b4fc" stroke-width="3"/>
        <circle cx="-228" cy="22" r="18" fill="#38bdf8"/>
        <circle cx="-132" cy="22" r="18" fill="#38bdf8"/>
        <line x1="-200" y1="-12" x2="-218" y2="8" stroke="#cbd5e1" stroke-width="4"/>
        <line x1="-160" y1="-12" x2="-142" y2="8" stroke="#cbd5e1" stroke-width="4"/>
      </g>`;
  } else if (/force|motion|newton|pulley|pendulum|gravity|slope|inclined|triangle|pythag|graph|parabola/.test(lower)) {
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <polygon points="-210,120 210,120 210,-90" fill="rgba(99,102,241,0.22)" stroke="#818cf8" stroke-width="4"/>
        <rect x="-26" y="-42" width="76" height="54" rx="8" fill="${pal.accent}" stroke="#fde68a" stroke-width="3" transform="rotate(-26.5 12 -15)"/>
        <line x1="18" y1="-18" x2="118" y2="-68" stroke="#34d399" stroke-width="5" stroke-linecap="round"/>
        <polygon points="124,-71 104,-71 112,-55" fill="#34d399"/>
        <line x1="12" y1="-15" x2="12" y2="82" stroke="#f472b6" stroke-width="4" stroke-dasharray="6 4"/>
        <text x="128" y="-76" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#34d399">F = m·a</text>
        <text x="26" y="72" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#f472b6">mg sin θ</text>
      </g>`;
  } else {
    // Rich scenic / architectural layered vector artwork for general creative prompts
    centerIllustration = `
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
        <circle cx="0" cy="-42" r="96" fill="${pal.accent}" opacity="0.22"/>
        <circle cx="0" cy="-42" r="64" fill="${pal.accent}" opacity="0.58"/>
        <path d="M-260,130 L-150,-15 L-60,72 L35,-58 L155,70 L215,15 L260,130 Z" fill="${pal.secondary}" opacity="0.34" stroke="${pal.secondary}" stroke-width="3"/>
        <path d="M-260,145 Q-130,90 0,130 T260,125 L260,170 L-260,170 Z" fill="rgba(15,23,42,0.78)"/>
        <path d="M-220,148 Q-80,108 40,144 T230,138" fill="none" stroke="${pal.accent}" stroke-width="3" opacity="0.8"/>
        <circle cx="-170" cy="-125" r="4" fill="#ffffff" opacity="0.85"/>
        <circle cx="155" cy="-140" r="3" fill="#ffffff" opacity="0.8"/>
        <circle cx="195" cy="-85" r="5" fill="#fde047" opacity="0.85"/>
        <circle cx="-120" cy="-85" r="3" fill="#bae6fd" opacity="0.8"/>
      </g>`;
  }

  const headerLines = cleanPrompt.slice(0, 74);
  const titleText = escapeXml(headerLines + (cleanPrompt.length > 74 ? '…' : ''));
  const badgeText = escapeXml(`${style.toUpperCase()} • ${aspectRatio} • NEXORA VISUAL STUDIO`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${pal.bg1}"/>
      <stop offset="100%" stop-color="${pal.bg2}"/>
    </linearGradient>
    <linearGradient id="lavaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fde047"/>
      <stop offset="50%" stop-color="#f97316"/>
      <stop offset="100%" stop-color="#dc2626"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgGrad)"/>
  <g stroke="rgba(148,163,184,0.10)" stroke-width="1">
    ${Array.from({ length: 12 }, (_, i) => {
      const x = Math.round(((i + 1) * width) / 13);
      return `<line x1="${x}" y1="0" x2="${x}" y2="${height}"/>`;
    }).join('')}
    ${Array.from({ length: 10 }, (_, i) => {
      const y = Math.round(((i + 1) * height) / 11);
      return `<line x1="0" y1="${y}" x2="${width}" y2="${y}"/>`;
    }).join('')}
  </g>
  <rect x="36" y="34" width="${Math.max(260, width - 72)}" height="68" rx="18" fill="${pal.cardBg}" stroke="rgba(129,140,248,0.45)" stroke-width="2"/>
  <text x="58" y="61" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="${pal.accent}">${badgeText}</text>
  <text x="58" y="87" font-family="system-ui, sans-serif" font-size="20" font-weight="800" fill="${pal.ink}">${titleText}</text>
  ${centerIllustration}
  <text x="${cx}" y="${height - 28}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="rgba(226,232,240,0.75)">Rendered locally without billing • Export ready in PNG &amp; JPG</text>
</svg>`;
}

/**
 * Browser helper: rasterizes an SVG string into a real base64 PNG or JPG data URL via Canvas.
 */
export async function renderSvgToRasterDataUrl(
  svgMarkup: string,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  aspectRatio: VisualAspectRatio = '1:1'
): Promise<string> {
  const { width, height } = resolveSvgDimensionsForAspectRatio(aspectRatio);
  const cleanSvg = sanitizeAndNormalizeVisualSvg(svgMarkup, aspectRatio);
  if (!cleanSvg) return '';

  const svgBlob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve('');
            return;
          }
          ctx.fillStyle = '#090d1f';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.92 : undefined);
          resolve(dataUrl || '');
        } catch {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = blobUrl;
    });
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
