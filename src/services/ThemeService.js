/**
 * Theme management service
 */

import { THEMES, applyTheme, getCurrentTheme, loadTheme, saveTheme } from '../utils/theme.js';

export class ThemeService {
  constructor() {
    this.currentTheme = THEMES.DARK;
    this.listeners = [];
  }
  
  /**
   * Initialize theme service
   */
  async init() {
    this.currentTheme = await loadTheme();
    this.setupThemeChangeListener();
  }
  
  /**
   * Get current theme
   * @returns {string} Current theme
   */
  getCurrentTheme() {
    return this.currentTheme;
  }
  
  /**
   * Set theme
   * @param {string} theme - Theme name
   */
  async setTheme(theme) {
    if (Object.values(THEMES).includes(theme)) {
      this.currentTheme = theme;
      applyTheme(theme);
      await saveTheme(theme);
      this.notifyListeners(theme);
    }
  }
  
  /**
   * Toggle theme
   * @returns {string} New theme
   */
  async toggleTheme() {
    const newTheme = this.currentTheme === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK;
    await this.setTheme(newTheme);
    return newTheme;
  }
  
  /**
   * Check if theme is dark
   * @returns {boolean} Is dark theme
   */
  isDark() {
    return this.currentTheme === THEMES.DARK;
  }
  
  /**
   * Check if theme is light
   * @returns {boolean} Is light theme
   */
  isLight() {
    return this.currentTheme === THEMES.LIGHT;
  }
  
  /**
   * Add theme change listener
   * @param {Function} callback - Callback function
   * @returns {Function} Unsubscribe function
   */
  onThemeChange(callback) {
    this.listeners.push(callback);
    
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }
  
  /**
   * Notify listeners of theme change
   * @param {string} theme - New theme
   */
  notifyListeners(theme) {
    this.listeners.forEach(callback => {
      try {
        callback(theme);
      } catch (error) {
        console.error('Error in theme change listener:', error);
      }
    });
  }
  
  /**
   * Setup theme change listener for system theme
   */
  setupThemeChangeListener() {
    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      
      const handleChange = (e) => {
        if (!localStorage.getItem('theme')) {
          const systemTheme = e.matches ? THEMES.DARK : THEMES.LIGHT;
          this.setTheme(systemTheme);
        }
      };
      
      mediaQuery.addEventListener('change', handleChange);
    }
  }
  
  /**
   * Get theme CSS variables
   * @returns {Object} CSS variables
   */
  getThemeVariables() {
    const root = document.documentElement;
    const computedStyle = getComputedStyle(root);
    
    return {
      bg: computedStyle.getPropertyValue('--bg').trim(),
      panel: computedStyle.getPropertyValue('--panel').trim(),
      text: computedStyle.getPropertyValue('--text').trim(),
      muted: computedStyle.getPropertyValue('--muted').trim(),
      line: computedStyle.getPropertyValue('--line').trim(),
      accent: computedStyle.getPropertyValue('--accent').trim(),
      primary: computedStyle.getPropertyValue('--primary').trim(),
      danger: computedStyle.getPropertyValue('--danger').trim(),
      ok: computedStyle.getPropertyValue('--ok').trim()
    };
  }
}
