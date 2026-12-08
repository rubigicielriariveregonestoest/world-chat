/*
 * Centralized Release Manifest & Semantic Versioning Registry
 * Traces the full patch progression chronologically from world_chat_plan.md
 * ("Update 1.0.0") to the present ("Update 1.9.13"), keeping /api/version,
 * Socket.IO popups, and Settings -> App Updates history cleanly synchronized.
 */
const pkg = require('../package.json');

const SEMVER_REGEX = /^\d+\.\d+\.\d+$/;

function formatUpdateLabel(version) {
  const clean = String(version || '').trim().replace(/^v/i, '');
  return SEMVER_REGEX.test(clean) ? `Update ${clean}` : `Update 1.0.0`;
}

// Chronological newest-first changelog tracing every milestone from initial launch (1.0.0) to present (1.9.13)
const RELEASE_HISTORY = [
  {
    version: '1.9.13',
    label: formatUpdateLabel('1.9.13'),
    updateNumber: 22,
    commit: 'latest',
    title: 'Geometric Isometric Grid, Perceptual OKLCH Contrast & Constellation Canvas',
    highlights: [
      'Rebuilt the celestial starfield on a deterministic staggered hexagonal/triangular lattice with subtle 60°/120° constellation edges, harmonic wave twinkling, isometric meteor lanes, and full OKLCH/sRGB canvas color parity',
      'Recalibrated Midnight Obsidian Dark and Crisp Alabaster Light OKLCH tokens with wider luminance separation, a subtle 60°/120° isometric backdrop grid, and stronger Color Widget figure-ground stepping',
      'Unified 44px header pills, framed the Hero Stage with a 3-column grid and orbital globe rings, and elevated the unified composer dock and Send CTA'
    ]
  },
  {
    version: '1.9.12',
    label: formatUpdateLabel('1.9.12'),
    updateNumber: 21,
    commit: 'latest',
    title: 'Cache-Busted Asset Delivery, Render PR Previews & OKLCH Fallbacks',
    highlights: [
      'Added ?v=1.9.12 asset cache-busting, Cache-Control: no-cache HTML/CSS/JS revalidation, and _v version-queried update reloads so returning visitors always receive the latest build',
      'Enabled automatic Render Pull Request previews in render.yaml so feature branches test cleanly in isolation without affecting main',
      'Added @supports not (color: oklch(...)) CSS theme fallbacks and JS oklchToSrgb255 rgb/rgba conversion for older browsers and WebViews'
    ]
  },
  {
    version: '1.9.11',
    label: formatUpdateLabel('1.9.11'),
    updateNumber: 20,
    commit: 'latest',
    title: 'Perceptual OKLCH Color System & Contrast Engine',
    highlights: [
      'Migrated Midnight Dark, Serene Light, Message Card Moods, and Streak hierarchies on feat/oklch-colors to perceptually uniform OKLCH color tokens',
      'Added a pure sRGB <-> OKLCH color & luminance engine for Color Widgets, neomorphic bubble domes, contrast text, and hue-locked 15m+ name flames while preserving hex picker and Socket.IO compatibility'
    ]
  },
  {
    version: '1.9.10',
    label: formatUpdateLabel('1.9.10'),
    updateNumber: 19,
    commit: 'latest',
    title: 'Serene Light Concave Profile Pill Dent & Hover Preservation',
    highlights: [
      'Matched Serene Light clicked/active #profile-btn and .glass-pill concave neomorphic dent styling with Midnight Dark theme',
      'Preserved active concave dent when hovering over an open profile pill across themes and customized Color Widgets'
    ]
  },
  {
    version: '1.9.9',
    label: formatUpdateLabel('1.9.9'),
    updateNumber: 18,
    commit: 'latest',
    title: 'Compact 10% Flame Streak Proportions',
    highlights: [
      'Reduced Streak Style: Flame sizes uniformly by 10% across all tiers (1m to 15m+) for cleaner framing behind circular avatars',
      'Preserved identical avatar-to-flame ratios across chat bubbles, the top-right header pill, profile dropdown, and Profile Settings previews'
    ]
  },
  {
    version: '1.9.8',
    label: formatUpdateLabel('1.9.8'),
    updateNumber: 17,
    commit: 'latest',
    title: 'Unified Chat-Bubble Streak Ratios & Seamless Behind-Circle Anchoring',
    highlights: [
      'Standardized avatar-to-streak proportions across chat bubbles, the top-right header pill, profile dropdown, and Profile Settings previews on both desktop and mobile',
      'Anchored Orbit Rays with an avatar-hugging perimeter rim and deeper ray roots so crowns stay cleanly seated behind the circle at every tier from 1m to 15m+',
      'Widened and centered the Flame cradle contour behind circular photos and monogram avatars so lower edges never detach or peek through unevenly'
    ]
  },
  {
    version: '1.9.7',
    label: formatUpdateLabel('1.9.7'),
    updateNumber: 16,
    commit: 'latest',
    title: 'WYSIWYG Composer Formatting, Toggle-to-Undo & Polish Removal',
    highlights: [
      'Upgraded the message composer to a live WYSIWYG rich-text field so Bold, Italic, Highlight, and Code display with true visual styling as you type—with zero raw asterisks, ==, or backtick tokens',
      'Added second-click toggle-to-undo across all four formatting buttons (including caret enter/exit and single-layer unwrapping on combined styles) with active toolbar highlights',
      'Improved rich-text bubble rendering for combined highlight + bold/italic formatting and removed the legacy Polish button from the beautifier popover'
    ]
  },
  {
    version: '1.9.6',
    label: formatUpdateLabel('1.9.6'),
    updateNumber: 15,
    commit: 'latest',
    title: 'Loudness-Matched SoundFX & Half-Volume Audibility',
    highlights: [
      'Redesigned quiet UI and sub-bass SoundFX (click, swipe start, menu transitions, toggles, modal settle, attach/detach, scroll, error toast, and Calm mood thunder/breeze) into crisp speaker-friendly harmonics that match the dB level of core chat sounds',
      'Routed all 20 SoundFX synthesizers through a unified master gain bus and gentle anti-clipping compressor with reliable gesture unlock so every effect stays clear and audible even at 50% volume',
      'Synced Enter-to-send success chimes with swipe-to-send and prevented silent attachment-cancel clicks during plain text sends'
    ]
  },
  {
    version: '1.9.5',
    label: formatUpdateLabel('1.9.5'),
    updateNumber: 14,
    commit: 'latest',
    title: 'Unified Grouped Bubble & Author Left-Edge Alignment',
    highlights: [
      'Moved behind-avatar streak gutter clearance onto the message list container so the first bubble, consecutive follow-up bubbles, and author names align along one exact vertical column across Orbit Rays and Flame styles on both desktop and mobile',
      'Synced author header left padding flush with the bubble left rail cleanly across standard and Message Card Mood messages'
    ]
  },
  {
    version: '1.9.4',
    label: formatUpdateLabel('1.9.4'),
    updateNumber: 13,
    commit: 'dd807aa',
    title: 'High-Contrast Message Card Moods Across All Themes & Custom Widgets',
    highlights: [
      'Added independent luminance & surface-tone adaptation for incoming, outgoing, and backdrop Color Widgets so message text and quote cards never show mismatched glow halos',
      'Upgraded Calm, Spotlight, and Greeting mood cards with atmospheric stage scrims, crisp unblurred Spotlight cones & LED pods, sharp Calm lightning/wind/leaves contrast, and unfaded Greeting confetti & sun rays across Light, Dark, and all customized Color Widgets'
    ]
  },
  {
    version: '1.9.3',
    label: formatUpdateLabel('1.9.3'),
    updateNumber: 12,
    commit: 'df785c5',
    title: 'Balanced Orbit Rays (-25%) & Early Flame (+5%) Proportions',
    highlights: [
      'Reduced all Streak Style: Orbit Rays phases by 25% so crowns frame circular avatars crisply without feeling oversized or overly wide',
      'Increased the first, second, and third early stages of Streak Style: Flame by 5% for clearer visibility while keeping progressive growth smooth'
    ]
  },
  {
    version: '1.9.2',
    label: formatUpdateLabel('1.9.2'),
    updateNumber: 11,
    commit: 'c38dfc2',
    title: 'Expanded Orbit Rays & Restored Behind-Avatar Flame Style',
    highlights: [
      'Fixed Orbit Rays streak visibility by expanding its size and span by 40% around circular profile pictures',
      'Removed flames beside usernames and renamed "Beside Name" to "Flame", restoring the volumetric 3D neomorphic fire behind avatars scaled down 10% for balanced framing',
      'Aligned all Orbit Rays, Flame, counter, and ignited name styles cleanly across both Light and Dark themes'
    ]
  },
  {
    version: '1.9.1',
    label: formatUpdateLabel('1.9.1'),
    updateNumber: 10,
    commit: 'df908ad',
    title: 'Fix Missing Chat Bubbles on Send',
    highlights: [
      'Fixed a client rendering error where missing HTML attribute escaping blocked newly sent messages and chat history bubbles from appearing in the live feed'
    ]
  },
  {
    version: '1.9.0',
    label: formatUpdateLabel('1.9.0'),
    updateNumber: 9,
    commit: '5acd38c',
    title: 'Solar Crown Returns: Switchable Streak Forms',
    highlights: [
      'The original orbiting solar crown around profile circles returns by default, sculpted cleanly for both Light and Dark skies',
      'Shift between the classic solar crown and sculpted embers beside your name anytime through Settings → Streak Style',
      'Whichever flame path you walk, reaching the pinnacle ignites the very name you wear in your chosen hue'
    ]
  },
  {
    version: '1.8.0',
    label: formatUpdateLabel('1.8.0'),
    updateNumber: 8,
    commit: 'da9fbaa',
    title: 'Embers Beside the Name: Rekindled Hierarchy of Flames',
    highlights: [
      'A hidden Streak returns—this time kindling sculpted embers right beside your user name across the room while keeping profile circles pristine',
      'Ascend the secret hierarchy of flames as your presence deepens, each tier flaring larger with tactile Light and Dark depth',
      'Reach the pinnacle and the ember ignites the very name you wear in your chosen hue'
    ]
  },
  {
    version: '1.7.4',
    label: formatUpdateLabel('1.7.4'),
    updateNumber: 7,
    commit: '12c6b2c',
    title: 'Theme Depth Parity, Strict Safe Mode & Streamlined UI',
    highlights: [
      'Matched Light-theme Profile Settings dropdown depth and hover elevation cleanly with Dark mode',
      'Tightened Safe Mode so blurred photos remain hidden on hover and reveal only when Click to View is clicked, styled with your Color Widget accent',
      'Streamlined profile and chat surfaces by removing experimental Discord iframe embeds and decorative overlays'
    ]
  },
  {
    version: '1.6.0',
    label: formatUpdateLabel('1.6.0'),
    updateNumber: 6,
    commit: '4d9ea09',
    title: 'Idle Pop Notifications & Popup History Split',
    highlights: [
      'Added PC and mobile idle pop notifications (floating jump-to-chat card, tab badge, and browser alerts) whenever someone chats while you are idle or away',
      'Update popups now showcase only Latest Highlights while Settings -> App Updates holds the complete traced History of Changes'
    ]
  },
  {
    version: '1.5.0',
    label: formatUpdateLabel('1.5.0'),
    updateNumber: 5,
    commit: 'da52813',
    title: 'Light Mood Readability, Dark Hover Parity & Reaction Users List',
    highlights: [
      'Refined Light-theme Message Card Mood effects with airy pastel tones so message text stays bright and readable',
      'Matched Dark-theme chat bubble hover rim transitions cleanly with Light mode across normal and Mood bubbles',
      'Click any reacted emoji pill beneath a chat bubble to see who reacted with Heart, Haha, Wow, Sad, or Angry'
    ]
  },
  {
    version: '1.4.0',
    label: formatUpdateLabel('1.4.0'),
    updateNumber: 4,
    commit: '73d1de9',
    title: 'Animated Message Card Moods, 3s Soundscapes & Light Theme Visibility',
    highlights: [
      'Upgraded Calm Note (wind, swirling leaves, storm & lightning), Spotlight (LED uplights, waving beams & inner glow), and Greeting (confetti, top-left party hat & proportionate sun rays) into endless behind-text bubble animations',
      'Made all Message Card Mood effects clearly visible across both Serene Light and Midnight Dark themes',
      'Added bespoke 3-second fading audio effects per mood plus a dedicated 5-second Message Card Mood cooldown'
    ]
  },
  {
    version: '1.3.0',
    label: formatUpdateLabel('1.3.0'),
    updateNumber: 3,
    commit: 'be3aaea',
    title: 'App Updates History & Semantic Versioning',
    highlights: [
      'Synchronized App Updates with strict "Update x.y.z" semantic versioning across Settings and live notifications',
      'Added the scrollable History of Changes timeline inside Settings -> App Updates'
    ]
  },
  {
    version: '1.2.0',
    label: formatUpdateLabel('1.2.0'),
    updateNumber: 2,
    commit: '50695b6',
    title: 'Theme Widget Isolation, Owner Delete, Reminders & Resilient Avatars',
    highlights: [
      'Isolated customized Color Widgets per theme (Midnight Dark vs. Serene Light) so neither overrides the other',
      'Added owner-only message deletion with accidental-tap confirmation and clean consecutive group promotion',
      'Added caring upload reminders plus >5 MB auto-resize, flexible image formats, and ephemeral-proof avatars'
    ]
  },
  {
    version: '1.1.2',
    label: formatUpdateLabel('1.1.2'),
    updateNumber: 1,
    commit: 'be99c11',
    title: 'Left Bubble Avatars, Distinguished User Icons & Update Notice Popup',
    highlights: [
      'Moved user profile photos onto the left side of chat bubbles paired with each user\'s distinguished icon',
      'Added selectable distinguished icons in Customize Profile & Widgets and live Update Notice prompts'
    ]
  },
  {
    version: '1.1.1',
    label: formatUpdateLabel('1.1.1'),
    updateNumber: 1,
    commit: '11fcb50',
    title: 'Noto Color Emojis, Globe Favicon, Profile Photos & Bubble Depth',
    highlights: [
      'Enabled Noto Color Emoji across reaction pills and chat drafting plus static globe sphere favicon',
      'Added saved-file custom profile photo cropping, mobile theme-switch speedups, and unclipped 3D convex bubble shadows'
    ]
  },
  {
    version: '1.1.0',
    label: formatUpdateLabel('1.1.0'),
    updateNumber: 1,
    commit: '44f7969',
    title: 'Trust & Calm Rebrand, Color Widgets, Beautifier & Reactions',
    highlights: [
      'Introduced Midnight Harbor Dark & Serene Alabaster Light neomorphic themes and customizable Color Widgets',
      'Launched pre-send message beautifier formatting, mood tags, and animated emoji reactions'
    ]
  },
  {
    version: '1.0.3',
    label: formatUpdateLabel('1.0.3'),
    updateNumber: 0,
    commit: '31be698',
    title: 'Mobile Header Alignment & Single-Row Presence Pill',
    highlights: [
      'Aligned header pills with safe-area padding and kept the live online counter compact on small mobile viewports'
    ]
  },
  {
    version: '1.0.2',
    label: formatUpdateLabel('1.0.2'),
    updateNumber: 0,
    commit: 'd984559',
    title: 'Tactile Dark & Harmonized Neomorphism Refinement',
    highlights: [
      'Unified convex 3D extrusion and concave sunken cavities across cards, composer tracks, and modals'
    ]
  },
  {
    version: '1.0.1',
    label: formatUpdateLabel('1.0.1'),
    updateNumber: 0,
    commit: '4566396',
    title: 'Adaptive SVG Icon System & Celestial Idle Engine',
    highlights: [
      'Introduced recessed neomorphic vector icon pods and 25-second celestial idle optimization for battery savings'
    ]
  },
  {
    version: '1.0.0',
    label: formatUpdateLabel('1.0.0'),
    updateNumber: 0,
    commit: 'de9f1ff',
    title: 'World Chat Initial Launch',
    highlights: [
      'Launched anonymous global live chatroom with swipe-to-send, 350-char limit, EXIF-stripped photo sharing, reply quotes, and Web Audio SoundFX'
    ]
  }
];

function buildReleaseInfo() {
  const pkgVersion = SEMVER_REGEX.test(String(pkg.version || '').trim())
    ? String(pkg.version).trim()
    : RELEASE_HISTORY[0].version;
  const activeEntry = RELEASE_HISTORY.find(r => r.version === pkgVersion) || RELEASE_HISTORY[0];

  return {
    version: activeEntry.version,
    label: formatUpdateLabel(activeEntry.version),
    buildId: `${activeEntry.version}-${Date.now().toString(36)}`,
    title: `World Chat ${formatUpdateLabel(activeEntry.version)} Available`,
    highlights: activeEntry.highlights,
    history: RELEASE_HISTORY
  };
}

module.exports = {
  RELEASE_HISTORY,
  formatUpdateLabel,
  buildReleaseInfo
};
