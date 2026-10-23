import { theme } from 'antd';

/*
  Design tokens for the monitoring UI. This palette is the single source: it feeds antd's
  ConfigProvider (so antd components match) and is written to CSS custom properties
  (--md-*, used by style/partials/monitor.css) by applyCssTokens().
*/
const palettes = {
  LIGHT: {
    bg: '#f3f5f7',
    surface: '#ffffff',
    surfaceMuted: '#f7f9fa',
    border: '#e1e5ea',
    borderStrong: '#c9d0d8',
    text: '#18212b',
    textSecondary: '#566170',
    textTertiary: '#8792a0',
    primary: '#1f6feb',
    success: '#1a7f37',
    warning: '#9a6700',
    danger: '#cf222e',
    info: '#0b7285',
    neutral: '#6e7781',
    successSoft: '#e6f4ea',
    warningSoft: '#fff4d6',
    dangerSoft: '#fdebec',
    infoSoft: '#e3f4f7',
    neutralSoft: '#eef1f4',
    rowHover: '#f2f6fb',
  },
  DARK: {
    bg: '#0e1217',
    surface: '#151b22',
    surfaceMuted: '#1a2129',
    border: '#262f39',
    borderStrong: '#34404c',
    text: '#e4e8ec',
    textSecondary: '#a1abb6',
    textTertiary: '#727d89',
    primary: '#4f8dff',
    success: '#3fb950',
    warning: '#d29922',
    danger: '#f85149',
    info: '#39c5cf',
    neutral: '#8b949e',
    successSoft: 'rgba(63, 185, 80, 0.14)',
    warningSoft: 'rgba(210, 153, 34, 0.16)',
    dangerSoft: 'rgba(248, 81, 73, 0.14)',
    infoSoft: 'rgba(57, 197, 207, 0.14)',
    neutralSoft: 'rgba(139, 148, 158, 0.14)',
    rowHover: '#1c2530',
  },
};

export const fontFamily =
  "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', Arial, sans-serif";
export const fontFamilyMono = "'Cascadia Mono', Consolas, 'SFMono-Regular', Menlo, monospace";

export const getPalette = (mode) => palettes[mode] || palettes.DARK;

export function getAntdTheme(mode) {
  const p = getPalette(mode);
  return {
    algorithm: [mode === 'LIGHT' ? theme.defaultAlgorithm : theme.darkAlgorithm, theme.compactAlgorithm],
    token: {
      colorPrimary: p.primary,
      colorSuccess: p.success,
      colorWarning: p.warning,
      colorError: p.danger,
      colorInfo: p.info,
      colorBgLayout: p.bg,
      colorBgContainer: p.surface,
      colorBgElevated: p.surface,
      colorBorder: p.borderStrong,
      colorBorderSecondary: p.border,
      colorText: p.text,
      colorTextSecondary: p.textSecondary,
      colorTextTertiary: p.textTertiary,
      fontFamily,
      fontFamilyCode: fontFamilyMono,
      fontSize: 13,
      borderRadius: 6,
      borderRadiusLG: 8,
      boxShadow: 'none',
      boxShadowSecondary: '0 4px 16px rgba(0, 0, 0, 0.12)',
    },
    components: {
      Layout: {
        bodyBg: p.bg,
        headerBg: p.surface,
        siderBg: p.surface,
        triggerBg: p.surfaceMuted,
        triggerColor: p.textSecondary,
        headerHeight: 52,
        headerPadding: '0 16px',
      },
      Menu: {
        itemBg: p.surface,
        subMenuItemBg: p.surface,
        itemSelectedBg: p.infoSoft,
        itemSelectedColor: p.primary,
        itemBorderRadius: 6,
        itemMarginInline: 8,
      },
      Card: {
        headerFontSize: 14,
        headerHeight: 44,
        boxShadowTertiary: 'none',
      },
      Table: {
        headerBg: p.surfaceMuted,
        headerColor: p.textSecondary,
        rowHoverBg: p.rowHover,
        borderColor: p.border,
        headerSplitColor: p.border,
        cellPaddingBlockSM: 6,
        cellPaddingInlineSM: 8,
      },
      Tabs: {
        horizontalItemPadding: '8px 0',
      },
    },
  };
}

const toVar = (key) => `--md-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/** Writes the palette for `mode` to :root as --md-* variables and sets data-theme. */
export function applyCssTokens(mode) {
  const root = document.documentElement;
  const p = getPalette(mode);
  Object.entries(p).forEach(([key, value]) => root.style.setProperty(toVar(key), value));
  root.style.setProperty('--md-font', fontFamily);
  root.style.setProperty('--md-font-mono', fontFamilyMono);
  root.dataset.theme = mode === 'LIGHT' ? 'light' : 'dark';
}
