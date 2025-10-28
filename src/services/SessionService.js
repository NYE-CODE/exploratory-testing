/**
 * Session management service
 */

import { getStorageItem, setStorageItem } from '../utils/storage.js';
import { StorageService } from './StorageService.js';

export class SessionService {
  constructor(storageService = null) {
    this.currentSession = null;
    this.sessions = [];
    this.storageService = storageService || new StorageService();
  }
  
  /**
   * Initialize service
   */
  async init() {
    await this.storageService.initialize();
    await this.loadSessions();
    await this.loadCurrentSession();
  }
  
  /**
   * Load all sessions
   */
  async loadSessions() {
    try {
      console.log('SessionService.loadSessions: Starting...');
      console.log('SessionService.loadSessions: isWorkFolderSelected:', this.storageService.isWorkFolderSelected());
      console.log('SessionService.loadSessions: directoryHandle:', !!this.storageService.directoryHandle);
      
      // Загружаем ТОЛЬКО из файловой системы
      if (this.storageService.isWorkFolderSelected() && this.storageService.directoryHandle) {
        this.sessions = await this.loadSessionsFromFileSystem();
        console.log('SessionService: Loaded sessions from file system:', this.sessions.length);
        if (this.sessions.length > 0) {
          console.log('SessionService: First session:', this.sessions[0].id, this.sessions[0].title);
        }
      } else {
        this.sessions = [];
        console.log('SessionService: No directory handle, sessions list is empty');
        if (!this.storageService.isWorkFolderSelected()) {
          console.log('SessionService: Work folder not selected');
        }
        if (!this.storageService.directoryHandle) {
          console.log('SessionService: Directory handle is null');
        }
      }
      return this.sessions;
    } catch (error) {
      console.error('SessionService.loadSessions: Error:', error);
      return [];
    }
  }
  
  /**
   * Load sessions from file system
   */
  async loadSessionsFromFileSystem() {
    try {
      const rootHandle = this.storageService.directoryHandle;
      const sessions = [];
      
      console.log('SessionService.loadSessionsFromFileSystem: Scanning directory...');
      
      // Получаем список всех папок в корневой директории
      let totalEntries = 0;
      let directories = 0;
      for await (const [name, handle] of rootHandle.entries()) {
        totalEntries++;
        console.log('SessionService: Found entry:', name, 'kind:', handle.kind);
        
        if (handle.kind === 'directory') {
          directories++;
          try {
            // Пытаемся прочитать session.json из любой папки
            console.log('SessionService: Checking directory:', name);
            const sessionFile = await handle.getFileHandle('session.json');
            const file = await sessionFile.getFile();
            const content = await file.text();
            const session = JSON.parse(content);
            console.log('SessionService: Loaded session from folder:', name, 'session id:', session.id);
            sessions.push(session);
          } catch (error) {
            console.log('SessionService: Could not load session from folder:', name, '(no session.json or invalid)');
          }
        }
      }
      
      console.log('SessionService: Total entries:', totalEntries, 'directories:', directories, 'sessions:', sessions.length);
      
      // Сортируем по дате создания
      sessions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      
      return sessions;
    } catch (error) {
      console.error('SessionService: Error loading sessions from file system:', error);
      return [];
    }
  }
  
  /**
   * Load current session
   */
  async loadCurrentSession() {
    try {
      const sessionId = await getStorageItem('currentSessionId');
      
      if (sessionId) {
        this.currentSession = this.sessions.find(s => s.id === sessionId);
      }
      return this.currentSession;
    } catch (error) {
      console.error('Error loading current session:', error);
      return null;
    }
  }
  
  /**
   * Create new session
   * @param {Object} sessionData - Session data
   * @returns {Object} Created session
   */
  async createSession(sessionData) {
    // Проверяем что рабочая папка выбрана
    if (!this.storageService.isWorkFolderSelected()) {
      throw new Error('Рабочая папка не выбрана. Перейдите в настройки и выберите папку для хранения данных.');
    }

    // Требуем доступ к файловой системе
    if (!this.storageService.directoryHandle) {
      throw new Error('Доступ к папке не предоставлен. Перейдите в настройки и выберите папку заново.');
    }

    const session = {
      id: this.generateId(),
      title: sessionData.title || 'Untitled Session',
      description: sessionData.description || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      records: []
    };

    this.sessions.push(session);
    await this.saveSessions();

    // Создаем файлы в выбранной папке
    await this.createSessionFiles(session);

    return session;
  }
  
  /**
   * Create session files in selected folder
   * @param {Object} session - Session object
   */
  async createSessionFiles(session) {
    try {
      console.log('SessionService.createSessionFiles: Creating files for session:', session.id);
      
      // Получаем directory handle напрямую из StorageService
      if (!this.storageService || !this.storageService.directoryHandle) {
        throw new Error('Доступ к папке не предоставлен. Перейдите в настройки и выберите папку заново.');
      }
      
      const rootHandle = this.storageService.directoryHandle;
      console.log('SessionService.createSessionFiles: Root handle name:', rootHandle.name);
      
      // Создаем папку сессии
      const sessionDir = await rootHandle.getDirectoryHandle(session.id, { create: true });
      console.log('SessionService.createSessionFiles: Created session directory:', session.id);
      
      // Создаем папку для скриншотов
      await sessionDir.getDirectoryHandle('screenshots', { create: true });
      console.log('SessionService.createSessionFiles: Created screenshots directory');
      
      // Создаем JSON файл сессии
      const sessionFile = await sessionDir.getFileHandle('session.json', { create: true });
      const writable = await sessionFile.createWritable();
      await writable.write(new TextEncoder().encode(JSON.stringify(session, null, 2)));
      await writable.close();
      
      console.log('SessionService: Session files created successfully for:', session.id);
      console.log('SessionService: Session data:', session);
    } catch (error) {
      console.error('SessionService: Error creating session files:', error);
      throw new Error('Failed to create session files: ' + error.message);
    }
  }
  
  /**
   * Get session by ID
   * @param {string} sessionId - Session ID
   * @returns {Object|null} Session or null
   */
  getSession(sessionId) {
    return this.sessions.find(s => s.id === sessionId) || null;
  }
  
  /**
   * Set current session
   * @param {string} sessionId - Session ID
   */
  async setCurrentSession(sessionId) {
    this.currentSession = this.getSession(sessionId);
    if (this.currentSession) {
      await setStorageItem('currentSessionId', sessionId);
    }
  }
  
  /**
   * Close current session
   */
  async closeCurrentSession() {
    this.currentSession = null;
    await setStorageItem('currentSessionId', null);
  }
  
  /**
   * Add record to current session
   * @param {Object} recordData - Record data
   * @returns {Object} Created record
   */
  async addRecord(recordData) {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    // Обрабатываем запись локально
    const record = await this.processRecord(recordData);
    
    // Update local session with the record
    this.currentSession.records.push(record);
    this.currentSession.updatedAt = new Date().toISOString();
    
    await this.saveSessions();
    
    return record;
  }
  
  /**
   * Process record data and save files
   * @param {Object} recordData - Record data
   * @returns {Object} Processed record
   */
  async processRecord(recordData) {
    const record = {
      id: this.generateId(),
      type: recordData.type,
      title: recordData.title,
      description: recordData.description || '',
      url: recordData.url || '',
      tags: Array.isArray(recordData.tags) ? recordData.tags : [],
      timestamp: new Date().toISOString(),
      screenshots: []
      // screenshotDataUrls НЕ нужен - изображения загружаются из файловой системы при необходимости
    };
    
    // Обрабатываем скриншоты - только сохраняем в файловую систему
    if (recordData.screenshots && recordData.screenshots.length > 0) {
      for (const screenshot of recordData.screenshots) {
        if (screenshot.name && screenshot.data) {
          // Сохраняем файл в выбранную папку
          const screenshotPath = await this.saveScreenshotFile(screenshot);
          record.screenshots.push(screenshotPath);
          
          console.log('SessionService: Screenshot saved to:', screenshotPath);
        }
      }
    }
    
    return record;
  }
  
  /**
   * Save screenshot file to selected folder
   * @param {Object} screenshot - Screenshot data
   * @returns {string} Relative path to screenshot
   */
  async saveScreenshotFile(screenshot) {
    try {
      // Получаем directory handle напрямую из StorageService
      if (!this.storageService || !this.storageService.directoryHandle) {
        throw new Error('Directory handle not available. Please select folder again.');
      }
      
      const rootHandle = this.storageService.directoryHandle;
      
      // Создаем папку сессии если не существует
      const sessionDir = await rootHandle.getDirectoryHandle(this.currentSession.id, { create: true });
      const screenshotsDir = await sessionDir.getDirectoryHandle('screenshots', { create: true });
      
      // Создаем файл скриншота
      const screenshotFile = await screenshotsDir.getFileHandle(screenshot.name, { create: true });
      const writable = await screenshotFile.createWritable();
      
      // Конвертируем данные в Uint8Array
      let uint8Array;
      if (screenshot.data instanceof Uint8Array) {
        uint8Array = screenshot.data;
      } else if (Array.isArray(screenshot.data)) {
        uint8Array = new Uint8Array(screenshot.data);
      } else {
        throw new Error('Invalid screenshot data format');
      }
      
      await writable.write(uint8Array);
      await writable.close();
      
      return `screenshots/${screenshot.name}`;
    } catch (error) {
      console.error('SessionService: Error saving screenshot:', error);
      throw new Error('Failed to save screenshot: ' + error.message);
    }
  }
  
  /**
   * Update record
   * @param {string} recordId - Record ID
   * @param {Object} updates - Updates to apply
   */
  async updateRecord(recordId, updates) {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    const record = this.currentSession.records.find(r => r.id === recordId);
    if (record) {
      // Обрабатываем новые скриншоты, если они есть
      const newScreenshots = updates.newScreenshots;
      delete updates.newScreenshots; // Удаляем из updates, чтобы не перезаписать массив screenshots
      
      // Обновляем остальные поля
      Object.assign(record, updates);
      record.updatedAt = new Date().toISOString();
      this.currentSession.updatedAt = new Date().toISOString();
      
      // Если есть новые скриншоты, сохраняем их
      if (newScreenshots && newScreenshots.length > 0) {
        console.log('SessionService.updateRecord: Saving new screenshots:', newScreenshots.length);
        console.log('SessionService.updateRecord: Screenshot data:', newScreenshots.map(s => ({ name: s.name, dataLength: s.data?.length })));
        
        // Инициализируем массив screenshots если его нет
        if (!record.screenshots) {
          record.screenshots = [];
        }
        
        // Сохраняем каждый новый скриншот
        for (const screenshot of newScreenshots) {
          try {
            const savedPath = await this.saveScreenshotFile(screenshot);
            if (savedPath) {
              record.screenshots.push(savedPath);
              console.log('SessionService.updateRecord: Screenshot saved:', savedPath);
            }
          } catch (error) {
            console.error('SessionService.updateRecord: Error saving screenshot:', error);
          }
        }
      }
      
      await this.saveSessions();
    }
  }
  
  /**
   * Delete record
   * @param {string} recordId - Record ID
   */
  async deleteRecord(recordId) {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    console.log('SessionService.deleteRecord: Deleting record with id:', recordId);
    console.log('SessionService.deleteRecord: Current records count:', this.currentSession.records.length);
    console.log('SessionService.deleteRecord: Available record IDs:', this.currentSession.records.map(r => r.id));
    
    const index = this.currentSession.records.findIndex(r => r.id === recordId);
    if (index !== -1) {
      console.log('SessionService.deleteRecord: Found record at index:', index);
      
      const record = this.currentSession.records[index];
      console.log('SessionService.deleteRecord: Record to delete:', record.title, 'ID:', record.id);
      
      // Удаляем связанные изображения из файловой системы
      if (record.screenshots && record.screenshots.length > 0) {
        await this.deleteRecordScreenshots(record);
      }
      
      // Удаляем запись из массива
      this.currentSession.records.splice(index, 1);
      this.currentSession.updatedAt = new Date().toISOString();
      
      console.log('SessionService.deleteRecord: Records count after delete:', this.currentSession.records.length);
      
      await this.saveSessions();
      console.log('SessionService.deleteRecord: Session saved');
    } else {
      console.warn('SessionService.deleteRecord: Record not found with id:', recordId);
      console.warn('SessionService.deleteRecord: Available record IDs:', this.currentSession.records.map(r => r.id));
      throw new Error(`Record not found with id: ${recordId}`);
    }
  }
  
  /**
   * Delete screenshots associated with a record
   * @param {Object} record - Record object
   */
  async deleteRecordScreenshots(record) {
    if (!this.storageService || !this.storageService.directoryHandle) {
      console.warn('SessionService.deleteRecordScreenshots: No directory handle available');
      return;
    }
    
    try {
      const rootHandle = this.storageService.directoryHandle;
      const sessionDir = await rootHandle.getDirectoryHandle(this.currentSession.id);
      
      for (const screenshotPath of record.screenshots) {
        try {
          // Разбираем путь: "screenshots/filename.jpg" -> папка + имя файла
          const pathString = typeof screenshotPath === 'string' ? screenshotPath : String(screenshotPath);
          const parts = pathString.split('/');
          const filename = parts.pop();
          const subdirs = parts;
          
          // Навигация к папке со скриншотами
          let currentDir = sessionDir;
          for (const subdir of subdirs) {
            if (subdir) {
              currentDir = await currentDir.getDirectoryHandle(subdir);
            }
          }
          
          // Удаляем файл
          await currentDir.removeEntry(filename);
          console.log('SessionService.deleteRecordScreenshots: Deleted screenshot:', pathString);
        } catch (error) {
          console.warn('SessionService.deleteRecordScreenshots: Could not delete screenshot:', screenshotPath, error.message);
        }
      }
    } catch (error) {
      console.error('SessionService.deleteRecordScreenshots: Error deleting screenshots:', error);
    }
  }
  
  /**
   * Delete entire session with all its data
   * @param {string} sessionId - Session ID
   */
  async deleteSession(sessionId) {
    try {
      console.log('SessionService.deleteSession: Deleting session:', sessionId);
      
      if (!this.storageService || !this.storageService.directoryHandle) {
        throw new Error('No directory handle available');
      }
      
      const rootHandle = this.storageService.directoryHandle;
      
      // Удаляем всю папку сессии (включая session.json и screenshots)
      await rootHandle.removeEntry(sessionId, { recursive: true });
      console.log('SessionService.deleteSession: Session folder deleted:', sessionId);
      
      // Удаляем сессию из массива sessions
      const sessionIndex = this.sessions.findIndex(s => s.id === sessionId);
      if (sessionIndex !== -1) {
        this.sessions.splice(sessionIndex, 1);
        console.log('SessionService.deleteSession: Session removed from array');
      }
      
      // Если это была текущая сессия, очищаем её
      if (this.currentSession && this.currentSession.id === sessionId) {
        this.currentSession = null;
        await this.closeCurrentSession();
        console.log('SessionService.deleteSession: Current session cleared');
      }
      
      console.log('SessionService.deleteSession: Session deleted successfully');
    } catch (error) {
      console.error('SessionService.deleteSession: Error:', error);
      throw new Error(`Не удалось удалить сессию: ${error.message}`);
    }
  }
  
  /**
   * Save sessions to storage
   */
  async saveSessions() {
    // Update sessions array to reflect current session changes
    if (this.currentSession && this.currentSession.id) {
      const sessionIndex = this.sessions.findIndex(s => s.id === this.currentSession.id);
      if (sessionIndex !== -1) {
        // Remove screenshotDataUrls from all records to save storage space
        const cleanedSession = {
          ...this.currentSession,
          records: this.currentSession.records.map(record => ({
            ...record,
            screenshotDataUrls: undefined,
            screenshotDataUrl: undefined
          }))
        };
        this.sessions[sessionIndex] = cleanedSession;
      }
    }

    // Не сохраняем список сессий в chrome.storage.local (данные только в ФС)

    // Сохраняем изменения текущей сессии в файл
    if (this.currentSession && this.currentSession.id && this.storageService.directoryHandle) {
      await this.updateSessionJsonFile(this.currentSession);
    }
  }
  
  /**
   * Update session JSON file in selected folder
   * @param {Object} session - Session object
   */
  async updateSessionJsonFile(session) {
    try {
      // Получаем directory handle напрямую из StorageService
      if (!this.storageService || !this.storageService.directoryHandle) {
        console.warn('SessionService: Directory handle not available, skipping file update');
        return;
      }
      
      const rootHandle = this.storageService.directoryHandle;
      
      // Создаем папку сессии если не существует
      const sessionDir = await rootHandle.getDirectoryHandle(session.id, { create: true });
      
      // Очищаем screenshotDataUrls перед сохранением в файл (чтобы не дублировать данные)
      const cleanedSession = {
        ...session,
        records: session.records.map(record => {
          const { screenshotDataUrls, screenshotDataUrl, ...cleanedRecord } = record;
          return cleanedRecord;
        })
      };
      
      // Обновляем JSON файл сессии
      const sessionFile = await sessionDir.getFileHandle('session.json', { create: true });
      const writable = await sessionFile.createWritable();
      await writable.write(new TextEncoder().encode(JSON.stringify(cleanedSession, null, 2)));
      await writable.close();
      
      console.log('SessionService: Session JSON file updated');
    } catch (error) {
      console.error('SessionService: Error updating session JSON file:', error);
    }
  }
  
  /**
   * Generate unique ID
   * @returns {string} Unique ID
   */
  generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }
  
  /**
   * Get session statistics
   * @param {string} sessionId - Session ID
   * @returns {Object} Statistics
   */
  getSessionStats(sessionId) {
    const session = this.getSession(sessionId);
    if (!session) return null;
    
    const records = session.records || [];
    const stats = {
      totalRecords: records.length,
      byType: {},
      byTag: {},
      dateRange: {
        start: null,
        end: null
      }
    };
    
    // Count by type
    records.forEach(record => {
      stats.byType[record.type] = (stats.byType[record.type] || 0) + 1;
      
      // Count by tag
      record.tags.forEach(tag => {
        stats.byTag[tag] = (stats.byTag[tag] || 0) + 1;
      });
    });
    
    // Date range
    if (records.length > 0) {
      const dates = records.map(r => new Date(r.timestamp)).sort();
      stats.dateRange.start = dates[0];
      stats.dateRange.end = dates[dates.length - 1];
    }
    
    return stats;
  }
}
