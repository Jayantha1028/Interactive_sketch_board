import { CanvasPreset, CanvasTheme } from '../types/studio';

export const UI_COLORS = {
  bg: '#0B0E14',
  surface: '#131822',
  surfaceElevated: '#1B2230',
  surfaceMuted: '#222B3B',
  border: '#273142',
  borderStrong: '#38465E',
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  accent: '#6366F1',
  accentBright: '#818CF8',
  accentSoft: 'rgba(99, 102, 241, 0.16)',
  teal: '#14B8A6',
  tealSoft: 'rgba(20, 184, 166, 0.16)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  selection: '#38BDF8',
  selectionFill: 'rgba(56, 189, 248, 0.10)',
};

export interface CanvasThemeSpec {
  id: CanvasTheme;
  label: string;
  background: string;
  gridColor: string;
  majorGridColor: string;
  symmetryColor: string;
  defaultInk: string;
}

export const CANVAS_THEMES: Record<CanvasTheme, CanvasThemeSpec> = {
  'studio-dark': {
    id: 'studio-dark',
    label: 'Obsidian Studio',
    background: '#111622',
    gridColor: '#1E293B',
    majorGridColor: '#2B3A52',
    symmetryColor: 'rgba(56, 189, 248, 0.45)',
    defaultInk: '#F8FAFC',
  },
  'archival-light': {
    id: 'archival-light',
    label: 'Archival Bristol',
    background: '#FFFFFF',
    gridColor: '#E2E8F0',
    majorGridColor: '#CBD5E1',
    symmetryColor: 'rgba(99, 102, 241, 0.45)',
    defaultInk: '#0F172A',
  },
  'warm-paper': {
    id: 'warm-paper',
    label: 'Warm Cotton',
    background: '#FAF6EE',
    gridColor: '#E8DFCF',
    majorGridColor: '#D6C7B2',
    symmetryColor: 'rgba(217, 119, 6, 0.45)',
    defaultInk: '#1F2421',
  },
  blueprint: {
    id: 'blueprint',
    label: 'Draft Blueprint',
    background: '#0C2D48',
    gridColor: '#184A73',
    majorGridColor: '#25679E',
    symmetryColor: 'rgba(125, 211, 252, 0.55)',
    defaultInk: '#E0F2FE',
  },
};

export interface ArtistPalette {
  name: string;
  colors: string[];
}

export const ARTIST_PALETTES: ArtistPalette[] = [
  {
    name: 'Ink & Graphite',
    colors: ['#FFFFFF', '#E2E8F0', '#94A3B8', '#475569', '#1E293B', '#090D16', '#F8FAFC', '#CBD5E1'],
  },
  {
    name: 'Studio Illustration',
    colors: ['#F43F5E', '#FB923C', '#FACC15', '#22C55E', '#14B8A6', '#38BDF8', '#818CF8', '#E879F9'],
  },
  {
    name: 'Editorial Earth',
    colors: ['#264653', '#2A9D8F', '#E9C46A', '#F4A261', '#E76F51', '#7F4F24', '#A68A64', '#EDE0D4'],
  },
  {
    name: 'Blueprint & UI',
    colors: ['#0F172A', '#334155', '#2563EB', '#0284C7', '#059669', '#D97706', '#DC2626', '#7C3AED'],
  },
];

export const CANVAS_PRESETS: CanvasPreset[] = [
  {
    id: 'illustration-4-3',
    name: 'Illustration 4:3',
    width: 1400,
    height: 1050,
    description: 'Balanced studio sheet for character & concept work',
    theme: 'studio-dark',
  },
  {
    id: 'storyboard-16-9',
    name: 'Storyboard 16:9',
    width: 1600,
    height: 900,
    description: 'Widescreen film & frame layout board',
    theme: 'archival-light',
  },
  {
    id: 'portrait-sketch',
    name: 'Portrait Pad',
    width: 1050,
    height: 1400,
    description: 'Vertical editorial & figure illustration sheet',
    theme: 'warm-paper',
  },
  {
    id: 'square-concept',
    name: 'Square 1:1',
    width: 1200,
    height: 1200,
    description: 'Icon, emblem, and symmetrical concept sheet',
    theme: 'studio-dark',
  },
  {
    id: 'draft-blueprint',
    name: 'Architectural Draft',
    width: 1500,
    height: 1000,
    description: 'Technical blueprint sheet with crisp drafting lines',
    theme: 'blueprint',
  },
];
