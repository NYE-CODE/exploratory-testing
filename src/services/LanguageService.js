/**
 * Language Service
 * Manages language settings and translations
 */

import { t } from '../utils/i18n.js';
import { getStorageItem, setStorageItem } from '../utils/storage.js';

export class LanguageService {
  constructor() {
    this.currentLanguage = 'ru';
    this.listeners = [];
  }
  
  async init() {
    try {
      const settings = await getStorageItem('settings', {});
      this.currentLanguage = settings.lang || 'ru';
      this.applyLanguage();
    } catch (error) {
      console.error('Error loading language settings:', error);
    }
  }
  
  getCurrentLanguage() {
    return this.currentLanguage;
  }
  
  async setLanguage(lang) {
    this.currentLanguage = lang;
    this.applyLanguage();
    
    // Save to storage
    try {
      const settings = await getStorageItem('settings', {});
      settings.lang = lang;
      await setStorageItem('settings', settings);
    } catch (error) {
      console.error('Error saving language settings:', error);
    }
    
    // Notify listeners
    this.notifyListeners();
  }
  
  applyLanguage() {
    document.documentElement.setAttribute('lang', this.currentLanguage);
  }
  
  translate(key) {
    const result = t(key, this.currentLanguage);
    if (key === 'btn_delete_session') {
      console.log('LanguageService: Translating', key, 'to', result, 'for language', this.currentLanguage);
    }
    return result;
  }
  
  addListener(callback) {
    this.listeners.push(callback);
  }
  
  removeListener(callback) {
    this.listeners = this.listeners.filter(listener => listener !== callback);
  }
  
  notifyListeners() {
    this.listeners.forEach(callback => callback(this.currentLanguage));
  }
}
