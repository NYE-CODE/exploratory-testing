/**
 * Options Application
 */

import { $, $$, createElement, addEventListener } from '../../utils/dom.js';
import { ThemeService } from '../../services/ThemeService.js';
import { LanguageService } from '../../services/LanguageService.js';
import { StorageService } from '../../services/StorageService.js';
import { ToastService } from '../../services/ToastService.js';
import { LoadingService } from '../../services/LoadingService.js';
import { getStorageItem, setStorageItem } from '../../utils/storage.js';
import { Button } from '../shared/Button.js';
import { Dropdown } from '../shared/Dropdown.js';

export class OptionsApp {
  constructor() {
    this.themeService = new ThemeService();
    this.languageService = new LanguageService();
    this.storageService = new StorageService();
    this.toastService = new ToastService();
    this.loadingService = new LoadingService();
    this.elements = {};
    this.cleanup = [];
    this.tags = [];
    this.lang = 'ru';
    this.theme = 'dark';
  }
  
  async init() {
    await this.themeService.init();
    await this.languageService.init();
    await this.storageService.initialize();
    this.setupElements();
    this.setupEventListeners();
    await this.loadData();
    this.updateLanguage();
    
    // Listen for language changes
    this.languageService.addListener(() => this.updateLanguage());
  }
  
  setupElements() {
    this.elements = {
      tags: $('#tags'),
      lang: $('#lang'),
      langDrop: $('#langDrop'),
      btnApplyLang: $('#btnApplyLang'),
      lblLanguage: $('#lblLanguage'),
      theme: $('#theme'),
      themeDrop: $('#themeDrop'),
      btnApplyTheme: $('#btnApplyTheme'),
      lblTheme: $('#lblTheme'),
      newTag: $('#newTag'),
      btnAddTag: $('#btnAddTag'),
      showUrlField: $('#showUrlField'),
      btnRemoveSelected: $('#btnRemoveSelected'),
      // Storage settings
      userFolderPath: $('#userFolderPath'),
      btnSelectFolder: $('#btnSelectFolder'),
      folderStatus: $('#folderStatus'),
      msg: $('#msg')
    };
  }
  
  setupEventListeners() {
    // Tag management
    this.elements.btnAddTag.addEventListener('click', () => this.addTag());
    this.elements.btnRemoveSelected.addEventListener('click', () => this.removeSelectedTags());
    
    // Language and theme
    this.elements.btnApplyLang.addEventListener('click', () => this.applyLanguage());
    this.elements.btnApplyTheme.addEventListener('click', () => this.applyTheme());
    
    // Form settings
    this.elements.showUrlField.addEventListener('change', () => this.toggleUrlField());
    
    // Storage settings
    this.elements.btnSelectFolder.addEventListener('click', () => this.selectUserFolder());
  }
  
  
  async loadData() {
    await this.loadSettings();
    await this.loadTheme();
    await this.loadStorageSettings();
    this.renderTags();
  }
  
  async loadSettings() {
    try {
      const settings = await getStorageItem('settings', {});
      
      // Инициализируем теги по умолчанию при первом запуске
      if (!settings.tags || settings.tags.length === 0) {
        this.tags = ["frontend", "backend", "ui", "security", "performance"];
        // Сохраняем дефолтные теги
        await this.saveTags();
      } else {
        this.tags = settings.tags;
      }
      
      this.lang = settings.lang || 'ru';
      
      // Загружаем настройку отображения URL поля
      this.elements.showUrlField.checked = settings.showUrlField !== false; // По умолчанию true
      
      this.elements.lang.value = this.lang;
    } catch (error) {
      console.error('Error loading settings:', error);
      // Fallback к дефолтным тегам
      this.tags = ["frontend", "backend", "ui", "security", "performance"];
    }
  }
  
  async loadTheme() {
    this.theme = this.themeService.getCurrentTheme();
    this.elements.theme.value = this.theme;
  }

  async loadStorageSettings() {
    try {
      const settings = await this.storageService.getSettings();
      
      // Validate accessibility of the folder
      const isValid = await this.storageService.validateWorkFolder();
      
      if (settings.workFolderPath && isValid) {
        this.elements.userFolderPath.value = settings.workFolderPath;
        this.updateFolderStatus(true);
      } else {
        this.elements.userFolderPath.value = '';
        this.updateFolderStatus(false);
      }
    } catch (error) {
      console.error('Error loading storage settings:', error);
      this.elements.userFolderPath.value = '';
      this.updateFolderStatus(false);
    }
  }
  
  renderTags() {
    this.elements.tags.innerHTML = '';
    
    this.tags.forEach(tag => {
      const tagElement = createElement('div', {
        className: 'tag',
        textContent: tag
      });
      
      tagElement.addEventListener('click', () => {
        tagElement.classList.toggle('selected');
      });
      
      this.elements.tags.appendChild(tagElement);
    });
  }
  
  async addTag() {
    const tagText = this.elements.newTag.value.trim();
    if (!tagText) return;
    
    if (!this.tags.includes(tagText)) {
      this.tags.push(tagText);
      this.elements.newTag.value = '';
      this.renderTags();
      await this.saveTags();
    }
  }
  
  async removeSelectedTags() {
    const selected = [...this.elements.tags.querySelectorAll('.tag.selected')].map(n => n.textContent);
    this.tags = this.tags.filter(tag => !selected.includes(tag));
    this.renderTags();
    await this.saveTags();
  }
  
  async saveTags() {
    try {
      const settings = await getStorageItem('settings', {});
      settings.tags = this.tags;
      settings.lang = this.lang;
      await setStorageItem('settings', settings);
      this.toastService.success(this.languageService.translate('msg_saved'));
    } catch (error) {
      console.error('Error saving tags:', error);
      this.toastService.error(this.languageService.translate('msg_error_saving'));
    }
  }
  
  async toggleUrlField() {
    try {
      const settings = await getStorageItem('settings', {});
      settings.showUrlField = this.elements.showUrlField.checked;
      await setStorageItem('settings', settings);
      this.toastService.success(this.languageService.translate('msg_saved'));
    } catch (error) {
      console.error('Error saving URL field setting:', error);
      this.toastService.error(this.languageService.translate('msg_error_saving'));
    }
  }
  
  async applyLanguage() {
    this.lang = this.elements.lang.value;
    await this.languageService.setLanguage(this.lang);
    await this.saveTags();
    this.toastService.success(this.languageService.translate('msg_language_changed'));
  }
  
  async applyTheme() {
    const selectedTheme = this.elements.theme.value;
    this.themeService.setTheme(selectedTheme);
    this.toastService.success(this.languageService.translate('msg_theme_changed'));
  }
  
  
  setMessage(text) {
    this.elements.msg.textContent = text || '';
    if (text) {
      setTimeout(() => this.elements.msg.textContent = '', 3000);
    }
  }
  
  updateLanguage() {
    // Update title
    document.querySelector('h1').textContent = this.languageService.translate('options_title');
    
    // Update section titles
    const sectionTitles = document.querySelectorAll('.form-section-title');
    if (sectionTitles[0]) sectionTitles[0].textContent = this.languageService.translate('language_theme_section');
    if (sectionTitles[1]) sectionTitles[1].textContent = this.languageService.translate('form_settings_section');
    if (sectionTitles[2]) sectionTitles[2].textContent = this.languageService.translate('default_tags');
    if (sectionTitles[3]) sectionTitles[3].textContent = this.languageService.translate('storage_title');
    
    // Update section descriptions
    const sectionDescriptions = document.querySelectorAll('.form-section-description');
    if (sectionDescriptions[0]) sectionDescriptions[0].textContent = this.languageService.translate('language_theme_description');
    if (sectionDescriptions[1]) sectionDescriptions[1].textContent = this.languageService.translate('form_settings_description');
    if (sectionDescriptions[2]) sectionDescriptions[2].textContent = this.languageService.translate('default_tags_description');
    if (sectionDescriptions[3]) sectionDescriptions[3].textContent = this.languageService.translate('storage_description');
    
    // Update labels
    const labels = document.querySelectorAll('label');
    labels.forEach(label => {
      const forAttr = label.getAttribute('for');
      if (forAttr === 'lang') label.textContent = this.languageService.translate('language_interface');
      if (forAttr === 'theme') label.textContent = this.languageService.translate('theme_interface');
    });
    
    // Update buttons
    this.elements.btnApplyLang.textContent = this.languageService.translate('btn_apply');
    this.elements.btnApplyTheme.textContent = this.languageService.translate('btn_apply');
    this.elements.btnAddTag.textContent = this.languageService.translate('btn_add_tag');
    this.elements.btnRemoveSelected.textContent = this.languageService.translate('btn_remove_selected');
    
    // Update placeholders
    this.elements.newTag.placeholder = this.languageService.translate('ph_new_tag');
    
    // Update elements with data-i18n attributes
    const elementsWithI18n = document.querySelectorAll('[data-i18n]');
    elementsWithI18n.forEach(element => {
      const key = element.getAttribute('data-i18n');
      if (key) {
        element.textContent = this.languageService.translate(key);
      }
    });
    
    // Update theme options
    const themeOptions = document.querySelectorAll('#theme option');
    if (themeOptions[0]) themeOptions[0].textContent = `🌙 ${this.languageService.translate('theme_dark_ru')}`;
    if (themeOptions[1]) themeOptions[1].textContent = `☀️ ${this.languageService.translate('theme_light_ru')}`;
    
    // Update storage settings
    this.updateStorageTranslations();
  }

  updateStorageTranslations() {
    // Update storage section title and description
    const storageTitle = document.querySelector('.form-section h3');
    const storageDescription = document.querySelector('.form-section p');
    if (storageTitle) storageTitle.textContent = this.languageService.translate('storage_title');
    if (storageDescription) storageDescription.textContent = this.languageService.translate('storage_description');
    
    // Update labels
    const userFolderLabel = document.querySelector('label[for="userFolderPath"]');
    if (userFolderLabel) userFolderLabel.textContent = this.languageService.translate('storage_user_folder_path');
    
    // Update buttons
    const selectFolderBtn = document.querySelector('#btnSelectFolder');
    if (selectFolderBtn) selectFolderBtn.textContent = this.languageService.translate('storage_select_folder');
    
    // Update placeholders
    const userFolderInput = document.querySelector('#userFolderPath');
    if (userFolderInput) userFolderInput.placeholder = this.languageService.translate('storage_folder_placeholder');
    
    // Update folder warning
    const folderWarning = document.querySelector('.form-text small, .form-section small.form-text');
    if (folderWarning) folderWarning.innerHTML = this.languageService.translate('folder_warning_required');
    
    // Update folder status
    const isSelected = this.storageService && this.storageService.isWorkFolderSelected();
    this.updateFolderStatus(isSelected);
  }

  // Storage settings methods

  async selectUserFolder() {
    try {
      const directoryHandle = await this.storageService.selectWorkFolder();
      this.elements.userFolderPath.value = directoryHandle.name;
      
      // Обновляем статус папки
      this.updateFolderStatus(true);
      
      this.toastService.success(this.languageService.translate('storage_folder_selected'));
    } catch (error) {
      this.toastService.error(this.languageService.translate('storage_folder_error') + ': ' + error.message);
    }
  }
  
  updateFolderStatus(isSelected) {
    if (isSelected) {
      this.elements.folderStatus.textContent = this.languageService.translate('folder_selected_ready');
      this.elements.folderStatus.style.color = 'var(--ok)';
    } else {
      this.elements.folderStatus.textContent = this.languageService.translate('folder_not_selected');
      this.elements.folderStatus.style.color = 'var(--danger)';
    }
  }

  
  destroy() {
    this.cleanup.forEach(cleanup => cleanup());
    this.languageService.removeListener(() => this.updateLanguage());
  }
}

// Initialize app
const app = new OptionsApp();
app.init();
