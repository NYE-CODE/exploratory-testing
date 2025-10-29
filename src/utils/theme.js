/**
 * Theme management utilities
 */

export const THEMES = {
  DARK: 'dark',
  LIGHT: 'light'
};

export const DEFAULT_THEME = THEMES.DARK;

/**
 * Apply theme to document
 * @param {string} theme - Theme name
 */
export function applyTheme(theme) {
  if (Object.values(THEMES).includes(theme)) {
    document.documentElement.setAttribute('data-theme', theme);
    return true;
  }
  return false;
}

/**
 * Get current theme
 * @returns {string} Current theme
 */
export function getCurrentTheme() {
  return document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
}

/**
 * Load theme from storage
 * @returns {Promise<string>} Loaded theme
 */
import { getStorageItem, setStorageItem } from './storage.js';

export async function loadTheme() {
  try {
    const settings = await getStorageItem('settings', {});
    const savedTheme = settings.theme || DEFAULT_THEME;
    applyTheme(savedTheme);
    return savedTheme;
  } catch (error) {
    console.error('Error loading theme:', error);
    applyTheme(DEFAULT_THEME);
    return DEFAULT_THEME;
  }
}

/**
 * Save theme to storage
 * @param {string} theme - Theme to save
 */
export async function saveTheme(theme) {
  try {
    const settings = await getStorageItem('settings', {});
    settings.theme = theme;
    await setStorageItem('settings', settings);
  } catch (error) {
    console.error('Error saving theme:', error);
  }
}

/**
 * Toggle between themes
 * @returns {string} New theme
 */
export function toggleTheme() {
  const current = getCurrentTheme();
  const newTheme = current === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK;
  applyTheme(newTheme);
  // fire and forget; persistence не блокирует UI
  void saveTheme(newTheme);
  return newTheme;
}

/**
 * Initialize theme system
 */
export function initTheme() {
  loadTheme();
}
