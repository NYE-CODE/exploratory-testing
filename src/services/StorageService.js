/**
 * Storage Service - управление различными типами хранилища
 */

import { restoreRootDirectoryHandle, ensurePermission, setRootDirectoryHandle, persistRootDirectoryHandle } from '../utils/db.js';

export class StorageService {
  constructor() {
    this.workFolderPath = null; // Обязательная рабочая папка
    this.directoryHandle = null; // Directory handle для File System Access API
    this.compressionLevel = 'medium';
    this.imageQuality = 0.8;
    this.maxImageSize = 2 * 1024 * 1024; // 2MB
  }

  /**
   * Инициализация сервиса
   */
  async initialize() {
    console.log('StorageService.initialize: Starting...');
    const settings = await this.getSettings();
    console.log('StorageService.initialize: Settings loaded:', settings);
    
    this.workFolderPath = settings.workFolderPath || null;
    this.compressionLevel = settings.compressionLevel || 'medium';
    this.imageQuality = settings.imageQuality || 0.8;
    this.maxImageSize = this.parseSize(settings.maxImageSize || '2MB');
    
    console.log('StorageService.initialize: workFolderPath:', this.workFolderPath);
    
    // Пытаемся восстановить directory handle из IndexedDB и проверяем права
    try {
      console.log('StorageService.initialize: Attempting to restore handle from IndexedDB...');
      const restored = await restoreRootDirectoryHandle();
      console.log('StorageService.initialize: Restored handle:', !!restored);
      
      if (restored) {
        console.log('StorageService.initialize: Checking permissions...');
        const granted = await ensurePermission(restored);
        console.log('StorageService.initialize: Permission granted:', granted);
        
        if (granted) {
          this.directoryHandle = restored;
          setRootDirectoryHandle(restored);
          console.log('StorageService: Restored handle with permission, handle name:', restored.name);
        } else {
          this.directoryHandle = null;
          console.log('StorageService: Restored handle without permission');
        }
      } else {
        this.directoryHandle = null;
        console.log('StorageService: No handle found in IndexedDB');
      }
    } catch (error) {
      console.log('StorageService: Could not restore directory handle:', error.message);
      console.error('StorageService: Error details:', error);
      this.directoryHandle = null;
    }
    
    // Если папка выбрана, но handle недоступен, нужно запросить папку заново
    if (this.workFolderPath && !this.directoryHandle) {
      console.log('StorageService: Work folder selected but handle not available, need to re-select');
    }
    
    console.log('StorageService: Initialized, workFolderPath:', this.workFolderPath, 'handle:', !!this.directoryHandle);
  }

  /**
   * Получить настройки хранилища
   */
  async getSettings() {
    const result = await chrome.storage.local.get([
      'workFolderPath',
      'compressionLevel',
      'imageQuality',
      'maxImageSize'
    ]);
    return result;
  }

  /**
   * Сохранить настройки хранилища
   */
  async saveSettings(settings) {
    await chrome.storage.local.set(settings);
    await this.initialize();
  }

  /**
   * Validate that the selected work folder is still accessible.
   * If not accessible, clear saved path and handle.
   * @returns {Promise<boolean>} true if accessible
   */
  async validateWorkFolder() {
    try {
      if (!this.workFolderPath) {
        this.directoryHandle = null;
        return false;
      }
      if (!this.directoryHandle) {
        // No handle in this context; treat as not accessible
        await this.saveSettings({ workFolderPath: null });
        this.directoryHandle = null;
        return false;
      }
      // Try to iterate entries to verify access and existence
      try {
        // Iterate at least one entry; if folder missing or access denied, this should throw
        // eslint-disable-next-line no-unused-vars
        for await (const _ of this.directoryHandle.entries()) {
          break;
        }
        return true;
      } catch (e) {
        console.warn('StorageService: Work folder not accessible, clearing saved path:', e?.message);
        await this.saveSettings({ workFolderPath: null });
        this.directoryHandle = null;
        return false;
      }
    } catch (error) {
      console.error('StorageService: validateWorkFolder error:', error);
      return false;
    }
  }

  /**
   * Выбрать рабочую папку (обязательно)
   */
  async selectWorkFolder() {
    try {
      console.log('StorageService: Attempting to show directory picker...');
      
      // Проверяем что API доступен
      if (!window.showDirectoryPicker) {
        throw new Error('File System Access API не поддерживается в этом браузере');
      }
      
      // Используем File System Access API
      const directoryHandle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'documents'
      });
      
      console.log('StorageService: Directory selected:', directoryHandle.name);
      
      this.workFolderPath = directoryHandle.name;
      this.directoryHandle = directoryHandle; // Сохраняем handle в StorageService
      await this.saveSettings({ workFolderPath: this.workFolderPath });
      
      // Сохраняем directory handle глобально и в IndexedDB
      try {
        await persistRootDirectoryHandle(directoryHandle);
        setRootDirectoryHandle(directoryHandle);
      } catch (e) {
        console.warn('StorageService: Failed to persist handle:', e?.message);
      }
      
      console.log('StorageService: Directory handle saved:', directoryHandle.name);
      return directoryHandle;
    } catch (error) {
      console.error('StorageService: Error selecting folder:', error);
      console.error('StorageService: Error type:', error.constructor.name);
      console.error('StorageService: Error message:', error.message);
      console.error('StorageService: Error stack:', error.stack);
      
      if (error.name === 'NotAllowedError') {
        throw new Error('Доступ к файловой системе запрещен. Разрешите доступ в настройках браузера.');
      } else if (error.name === 'AbortError') {
        throw new Error('Выбор папки отменен пользователем.');
      } else {
        throw new Error(`Не удалось выбрать папку: ${error.message || error.toString()}`);
      }
    }
  }

  /**
   * Сохранить directory handle
   */
  async saveDirectoryHandle(directoryHandle) {
    // Сохраняем handle в памяти для текущей сессии
    try {
      await persistRootDirectoryHandle(directoryHandle);
      setRootDirectoryHandle(directoryHandle);
      console.log('StorageService: Directory handle saved in memory & IndexedDB');
      
      // Также сохраняем путь в chrome.storage.local для background script
      await chrome.storage.local.set({ 
        workFolderPath: this.workFolderPath,
        workFolderSelected: true 
      });
      
      // Сохраняем handle в StorageService для текущей сессии
      this.directoryHandle = directoryHandle;
    } catch (error) {
      console.error('Ошибка сохранения directory handle:', error);
    }
  }

  /**
   * Проверить выбрана ли рабочая папка
   */
  isWorkFolderSelected() {
    return this.workFolderPath !== null && this.workFolderPath !== '';
  }

  /**
   * Получить путь для хранения сессии
   */
  getSessionPath(sessionId) {
    if (!this.isWorkFolderSelected()) {
      throw new Error('Рабочая папка не выбрана. Перейдите в настройки и выберите папку.');
    }
    return `${this.workFolderPath}/sessions/${sessionId}`;
  }

  /**
   * Получить корневую папку для всех данных
   */
  getWorkFolderPath() {
    if (!this.isWorkFolderSelected()) {
      throw new Error('Рабочая папка не выбрана. Перейдите в настройки и выберите папку.');
    }
    return this.workFolderPath;
  }

  /**
   * Сжать изображение
   */
  async compressImage(file, quality = this.imageQuality) {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      
      img.onload = () => {
        // Вычисляем размер с учетом качества
        const maxWidth = 1920;
        const maxHeight = 1080;
        let { width, height } = img;
        
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width *= ratio;
          height *= ratio;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        ctx.drawImage(img, 0, 0, width, height);
        
        // Конвертируем в JPEG с качеством
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Проверить размер файла
   */
  validateFileSize(file) {
    if (file.size > this.maxImageSize) {
      throw new Error(`Файл слишком большой: ${this.formatSize(file.size)} > ${this.formatSize(this.maxImageSize)}`);
    }
    return true;
  }

  /**
   * Форматировать размер файла
   */
  formatSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Парсить размер из строки
   */
  parseSize(sizeStr) {
    const units = { 'B': 1, 'KB': 1024, 'MB': 1024*1024, 'GB': 1024*1024*1024 };
    const match = sizeStr.match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/i);
    if (!match) return 2 * 1024 * 1024; // 2MB по умолчанию
    return parseFloat(match[1]) * units[match[2].toUpperCase()];
  }

  /**
   * Получить статистику хранилища
   */
  async getStorageStats() {
    if (!this.isWorkFolderSelected()) {
      return {
        type: 'not-selected',
        path: 'Не выбрана',
        used: 'N/A',
        limit: 'N/A'
      };
    }
    
    return {
      type: 'work-folder',
      path: this.workFolderPath,
      used: 'Неограниченно',
      limit: 'Неограниченно'
    };
  }
}
