/**
 * Popup Application
 */

import { $, $$, createElement, addEventListener } from '../../utils/dom.js';
import { SessionService } from '../../services/SessionService.js';
import { ThemeService } from '../../services/ThemeService.js';
import { LanguageService } from '../../services/LanguageService.js';
import { StorageService } from '../../services/StorageService.js';
import { ToastService } from '../../services/ToastService.js';
import { LoadingService } from '../../services/LoadingService.js';
import { Button } from '../shared/Button.js';
import { Modal } from '../shared/Modal.js';

export class PopupApp {
  constructor() {
    this.storageService = new StorageService();
    this.sessionService = new SessionService(this.storageService);
    this.themeService = new ThemeService();
    this.languageService = new LanguageService();
    this.toastService = new ToastService();
    this.loadingService = new LoadingService();
    this.elements = {};
    this.cleanup = [];
  }
  
  async init() {
    await this.storageService.initialize();
    await this.sessionService.init();
    await this.themeService.init();
    await this.languageService.init();
    
    // Если рабочая папка выбрана, но доступа нет, предложим восстановить доступ (как на Recent/Report)
    try {
      if (this.storageService.isWorkFolderSelected() && !this.storageService.directoryHandle) {
        // В попапе showDirectoryPicker требует жест пользователя, показываем кнопку для восстановления доступа
        this.renderAccessRequest();
      }
    } catch (e) {
      console.warn('PopupApp.init: access restore check failed:', e?.message);
    }

    this.setupElements();
    this.setupEventListeners();
    this.loadData();
    await this.updateLanguage();
    
    // Listen for language changes
    this.languageService.addListener(async () => await this.updateLanguage());
    
    // Listen for edit messages
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'edit-record') {
        this.loadRecordForEdit(message.record, message.recordIndex);
      }
      
      if (message.type === 'download-zip') {
        this.handleZipDownload(message.data, message.filename);
        sendResponse({ ok: true });
      }
    });
  }

  renderAccessRequest() {
    try {
      // Вставляем компактный баннер в карточку сессии
      const sessionCard = document.getElementById('session');
      if (!sessionCard || document.getElementById('grantAccessNotice')) return;
      const notice = document.createElement('div');
      notice.id = 'grantAccessNotice';
      notice.className = 'alert alert-info';
      notice.style.marginTop = '8px';
      notice.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px;">
          <span>${this.languageService.translate('storage_access_required')}</span>
          <button id="btnGrantAccessPopup" class="btn btn-primary">${this.languageService.translate('storage_grant_access')}</button>
        </div>
      `;
      sessionCard.appendChild(notice);
      const btn = document.getElementById('btnGrantAccessPopup');
      if (btn) {
        btn.addEventListener('click', async () => {
          try {
            btn.disabled = true;
            btn.textContent = this.languageService.translate('storage_connecting');
            await this.storageService.selectWorkFolder();
            await this.sessionService.init();
            // Перезагружаем список сессий и заголовки
            await this.loadSessionsList();
            await this.refreshSessionTitle();
            this.toastService.success(this.languageService.translate('storage_access_connected'));
            notice.remove();
          } catch (e) {
            this.toastService.error(this.languageService.translate('storage_access_denied').replace('{msg}', e.message));
            btn.disabled = false;
            btn.textContent = this.languageService.translate('storage_grant_access');
          }
        });
      }
    } catch {}
  }
  
  setupElements() {
    this.elements = {
      sessionSelect: $('#sessionSelect'),
      sessionTitle: $('#sessionTitle'),
      activeSessionTitle: $('#activeSessionTitle'),
      btnCreateSession: $('#btnCreateSession'),
      btnCloseSession: $('#btnCloseSession'),
      type: $('#type'),
      title: $('#title'),
      description: $('#description'),
      url: $('#url'),
      screenshot: $('#screenshot'),
      dropzone: $('#dropzone'),
      btnPick: $('#btnPick'),
      previews: $('#previews'),
      tags: $('#tags'),
      btnAdd: $('#btnAdd'),
      btnMenu: $('#btnMenu'),
      menu: $('#menu'),
      msg: $('#msg')
    };
    
    console.log('PopupApp: Elements initialized:', {
      btnAdd: !!this.elements.btnAdd,
      title: !!this.elements.title,
      sessionService: !!this.sessionService
    });
  }
  
  setupEventListeners() {
    // Session management
    this.elements.sessionSelect.addEventListener('change', () => this.handleSessionChange());
    this.elements.btnCreateSession.addEventListener('click', () => this.createSession());
    this.elements.btnCloseSession.addEventListener('click', () => this.closeSession());
    
    // Form submission
    if (this.elements.btnAdd) {
      this.elements.btnAdd.addEventListener('click', () => {
        console.log('PopupApp: Add button clicked');
        this.addRecord();
      });
    } else {
      console.error('PopupApp: btnAdd element not found');
    }
    
    // Menu
    this.elements.btnMenu.addEventListener('click', () => this.toggleMenu());
    this.elements.menu.addEventListener('click', (e) => this.handleMenuClick(e));
    
    // File handling
    this.elements.btnPick.addEventListener('click', () => this.elements.screenshot.click());
    this.elements.screenshot.addEventListener('change', () => this.handleFileChange());
    
    // Drag and drop
    this.setupDragAndDrop();
    
    // Paste from clipboard
    document.addEventListener('paste', (e) => this.handlePaste(e));
    
    // Close menu when clicking outside
    document.addEventListener('click', (e) => this.handleOutsideClick(e));
  }
  
  setupDragAndDrop() {
    const dropzone = this.elements.dropzone;
    
    const handleDragOver = (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--accent)';
    };
    
    const handleDragLeave = () => {
      dropzone.style.borderColor = 'var(--line)';
    };
    
    const handleDrop = (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--line)';
      
      if (e.dataTransfer?.files?.length) {
        const dt = new DataTransfer();
        [...this.elements.screenshot.files, ...e.dataTransfer.files].forEach(f => dt.items.add(f));
        this.elements.screenshot.files = dt.files;
        this.handleFileChange();
      }
    };
    
    this.cleanup.push(addEventListener(dropzone, 'dragover', handleDragOver));
    this.cleanup.push(addEventListener(dropzone, 'dragleave', handleDragLeave));
    this.cleanup.push(addEventListener(dropzone, 'drop', handleDrop));
  }
  
  async loadData() {
    await this.loadSessionsList();
    await this.refreshSessionTitle();
    await this.loadTags();
    await this.ensureUrl();
    await this.loadUrlFieldSetting();
  }
  
  async loadSessionsList() {
    try {
      // Show loading skeleton for session select
      const sessionGroup = this.elements.sessionSelect.closest('.session-select-group');
      if (sessionGroup) {
        // Hide the select temporarily and show skeleton
        this.elements.sessionSelect.style.display = 'none';
        this.loadingService.show('session-select', sessionGroup, 'form', { fields: 1 });
      }
      
      // Simulate loading delay
      await new Promise(resolve => setTimeout(resolve, 300));
      
      const sessions = await this.sessionService.loadSessions();
      
      // Hide loading skeleton and show select
      this.loadingService.hide('session-select');
      
      // Ensure we have the correct DOM element
      let sessionSelect = document.getElementById('sessionSelect');
      if (!sessionSelect) {
        console.error('PopupApp: sessionSelect element not found after skeleton hide');
        return;
      }
      
      // Update the reference and show the element (rebinding events because skeleton restore recreated DOM)
      this.elements.sessionSelect = sessionSelect;
      this.elements.sessionSelect.style.display = '';
      this.elements.sessionSelect.disabled = false;
      // Re-attach change handler (listeners were lost when innerHTML was restored)
      this.elements.sessionSelect.addEventListener('change', () => this.handleSessionChange());
      
      // Очищаем дропдаун
      this.elements.sessionSelect.innerHTML = `<option value="">-- ${this.languageService.translate('select_session')} --</option>`;
      
      // Заполняем сессиями
      sessions.forEach(session => {
        const option = createElement('option', {
          value: session.id,
          textContent: session.title || session.id
        });
        this.elements.sessionSelect.appendChild(option);
      });
      
      // Если есть активная сессия, выбираем её
      if (this.sessionService.currentSession) {
        this.elements.sessionSelect.value = this.sessionService.currentSession.id;
      }
      
      // Обновляем лейбл с учетом текущего языка
      const sessionLabel = document.querySelector('label[for="sessionSelect"]');
      if (sessionLabel) {
        sessionLabel.textContent = this.languageService.translate('select_session');
      }
      
    } catch (error) {
      console.error('Error loading sessions list:', error);
      this.loadingService.hide('session-select');
      
      // Ensure we have the correct DOM element
      let sessionSelect = document.getElementById('sessionSelect');
      if (sessionSelect) {
        this.elements.sessionSelect = sessionSelect;
        this.elements.sessionSelect.style.display = '';
      }
    }
  }
  
  async refreshSessionTitle() {
    const session = this.sessionService.currentSession;
    console.log('PopupApp.refreshSessionTitle: session =', session);
    
    if (session) {
      // Показываем информацию об активной сессии
      this.elements.activeSessionTitle.textContent = `${this.languageService.translate('active_session')}: ${session.title || session.id}`;
      this.elements.activeSessionTitle.style.display = '';
      this.elements.sessionTitle.style.display = 'none';
      
      // Показываем кнопку "Close", скрываем "Create session"
      this.elements.btnCreateSession.style.display = 'none';
      this.elements.btnCloseSession.style.display = '';
      
      // При активной сессии выбор блокируем (для смены нужно закрыть сессию)
      this.elements.sessionSelect.disabled = true;
      console.log('PopupApp.refreshSessionTitle: Active session shown, selection disabled');
      console.log('PopupApp.refreshSessionTitle: btnCreateSession display =', this.elements.btnCreateSession.style.display);
      console.log('PopupApp.refreshSessionTitle: btnCloseSession display =', this.elements.btnCloseSession.style.display);
    } else {
      // Показываем "No active session"
      this.elements.sessionTitle.textContent = this.languageService.translate('no_active_session');
      this.elements.sessionTitle.style.display = '';
      this.elements.activeSessionTitle.style.display = 'none';
      
      // Показываем кнопку "Create session", скрываем "Close"
      this.elements.btnCreateSession.style.display = '';
      this.elements.btnCloseSession.style.display = 'none';
      
      this.elements.sessionSelect.disabled = false; // Разрешаем выбор
      console.log('PopupApp.refreshSessionTitle: Showing create button - no active session');
    }
  }
  
  async handleSessionChange() {
    const selectedSessionId = this.elements.sessionSelect.value;
    console.log('PopupApp.handleSessionChange: selectedSessionId =', selectedSessionId);
    
    if (!selectedSessionId) {
      return;
    }
    
    try {
      // Устанавливаем выбранную сессию как активную
      await this.sessionService.setCurrentSession(selectedSessionId);
      console.log('PopupApp.handleSessionChange: currentSession after set =', this.sessionService.currentSession);
      await this.refreshSessionTitle();
      console.log('PopupApp.handleSessionChange: UI refreshed');
      this.toastService.success(`${this.languageService.translate('msg_session_opened')}: ${selectedSessionId}`);
    } catch (error) {
      console.error('Error changing session:', error);
      this.toastService.error(`${this.languageService.translate('msg_error_prefix')}${error.message}`);
    }
  }
  
  async loadTags() {
    try {
      // Загружаем теги из настроек
      const settings = await chrome.storage.local.get('settings');
      const tags = settings.settings?.tags || ["frontend", "backend", "ui", "security", "performance"];
      
      this.elements.tags.innerHTML = '';
      
      if (tags.length === 0) {
        // Показываем сообщение, если нет тегов
        this.elements.tags.innerHTML = '<p class="muted" style="font-size: 12px;">Нет доступных тегов. Добавьте теги в настройках.</p>';
        return;
      }
      
      tags.forEach(tag => {
        const tagElement = createElement('div', {
          className: 'tag',
          textContent: tag
        });
        
        tagElement.addEventListener('click', () => {
          tagElement.classList.toggle('selected');
        });
        
        this.elements.tags.appendChild(tagElement);
      });
    } catch (error) {
      console.error('Error loading tags:', error);
      // Fallback к дефолтным тегам
      const defaultTags = ["frontend", "backend", "ui", "security", "performance"];
      defaultTags.forEach(tag => {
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
  }
  
  async ensureUrl() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.url) {
        this.elements.url.value = tab.url;
      }
    } catch (error) {
      console.error('Error getting current URL:', error);
    }
  }
  
  async loadUrlFieldSetting() {
    try {
      const settings = await chrome.storage.local.get(['settings']);
      const showUrlField = settings.settings?.showUrlField !== false; // По умолчанию true
      
      const urlField = this.elements.url.closest('.form-group');
      if (urlField) {
        urlField.style.display = showUrlField ? 'block' : 'none';
      }
    } catch (error) {
      console.error('Error loading URL field setting:', error);
    }
  }
  
  async createSession() {
    try {
      // 1) Требуем выбранную папку в настройках
      if (!this.storageService.isWorkFolderSelected()) {
        this.toastService.warning(this.languageService.translate('storage_access_required_short'));
        return;
      }

      // 2) Если нет доступа (handle), НЕ открываем диалог автоматически
      if (!this.storageService.directoryHandle) {
        const ok = confirm('Нужно подтвердить доступ к выбранной папке. Подключить доступ сейчас?');
        if (!ok) {
          this.toastService.info(this.languageService.translate('storage_access_not_connected'));
          return;
        }
        try {
          await this.storageService.selectWorkFolder();
        } catch (e) {
          this.toastService.error(this.languageService.translate('storage_access_failed').replace('{msg}', e.message));
          return;
        }
      }

      // 3) Повторная проверка доступа
      if (!this.storageService.directoryHandle) {
        this.toastService.warning(this.languageService.translate('storage_access_required_short'));
        return;
      }

      // 4) Запрашиваем данные сессии
      const title = prompt('Название сессии?', '') || undefined;
      const description = prompt('Описание (опционально)?', '') || undefined;

      this.toastService.info(this.languageService.translate('msg_create_session'));

      // Show loading skeleton for session actions (disabled for now)
      // const sessionActions = document.querySelector('.actions');
      // if (sessionActions) {
      //   this.loadingService.show(sessionActions, 'form', 1, 'session-creation');
      // }

      const session = await this.sessionService.createSession({ title, description });
      await this.sessionService.setCurrentSession(session.id);
      await this.loadSessionsList(); // Обновляем список сессий
      await this.refreshSessionTitle();
      
      // Hide loading skeleton (disabled for now)
      // this.loadingService.hide('session-creation');
      
      this.toastService.success(this.languageService.translate('msg_session_created'));
    } catch (error) {
      console.error('PopupApp: Error creating session:', error);
      this.toastService.error(this.languageService.translate('msg_error_saving') + ': ' + error.message);
    }
  }
  
  async closeSession() {
    if (!this.sessionService.currentSession) {
      this.toastService.warning(this.languageService.translate('no_active_session'));
      return;
    }
    
    if (!confirm(this.languageService.translate('confirm_close_session'))) return;
    
    try {
      // Show loading skeleton for session actions (disabled for now)
      // const sessionActions = document.querySelector('.actions');
      // if (sessionActions) {
      //   this.loadingService.show(sessionActions, 'form', 1, 'session-closing');
      // }

      await this.sessionService.closeCurrentSession();
      await this.loadSessionsList(); // Обновляем список сессий
      await this.refreshSessionTitle();
      
      // Hide loading skeleton (disabled for now)
      // this.loadingService.hide('session-closing');
      
      this.toastService.success(this.languageService.translate('msg_session_closed'));
    } catch (error) {
      // this.loadingService.hide('session-closing');
      this.toastService.error(this.languageService.translate('msg_error_saving') + ': ' + error.message);
    }
  }
  
  async addRecord() {
    console.log('PopupApp: addRecord called');
    console.log('PopupApp: Current session:', this.sessionService.currentSession);
    console.log('PopupApp: Title value:', this.elements.title.value);
    
    if (!this.sessionService.currentSession) {
      console.log('PopupApp: No current session, showing warning');
      this.toastService.warning(this.languageService.translate('msg_create_session_first'));
      return;
    }
    
    if (!this.elements.title.value.trim()) {
      console.log('PopupApp: No title provided, showing warning');
      this.toastService.warning(this.languageService.translate('msg_title_required'));
      return;
    }
    
    // Show loading skeleton for form (disabled for now to avoid DOM issues)
    // const formContainer = document.querySelector('.form-row, .form-group');
    // if (formContainer) {
    //   this.loadingService.show(formContainer, 'form', 1, 'record-creation');
    // }
    
    this.toastService.info(this.languageService.translate('msg_adding_record'));
    
    try {
      const screenshots = await this.filesToPayload(this.elements.screenshot.files || []);
      const selectedTags = this.getSelectedTags();
      
      const recordData = {
        type: this.elements.type.value,
        title: this.elements.title.value.trim(),
        description: this.elements.description.value.trim(),
        url: this.elements.url.value.trim(),
        tags: selectedTags,
        screenshots
      };
      
      const record = await this.sessionService.addRecord(recordData);
      
      // Clear form
      this.elements.title.value = '';
      this.elements.description.value = '';
      this.elements.screenshot.value = '';
      this.elements.previews.innerHTML = '';
      
      this.toastService.success(this.languageService.translate('msg_record_added'));
    } catch (error) {
      this.toastService.error(this.languageService.translate('msg_error_saving') + ': ' + error.message);
    } finally {
      // Hide loading skeleton (disabled for now)
      // this.loadingService.hide('record-creation');
    }
  }
  
  getSelectedTags() {
    return [...this.elements.tags.querySelectorAll('.tag.selected')].map(n => n.textContent);
  }
  
  async filesToPayload(files) {
    const out = [];
    const settings = await this.storageService.getSettings();
    
    for (const file of files) {
      // Validate file size
      this.storageService.validateFileSize(file);
      
      // Compress image if needed
      let processedFile = file;
      if (file.type.startsWith('image/')) {
        try {
          const compressedDataUrl = await this.storageService.compressImage(file, settings.imageQuality);
          
          // Convert data URL back to Uint8Array
          const response = await fetch(compressedDataUrl);
          const arrayBuffer = await response.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);
          
          processedFile = new File([uint8Array], file.name, { type: file.type });
        } catch (error) {
          console.warn('Failed to compress image, using original:', error);
        }
      }
      
      const buf = await processedFile.arrayBuffer();
      const uint8Array = new Uint8Array(buf);
      const dataArray = Array.from(uint8Array);
      out.push({ name: processedFile.name, data: dataArray });
    }
    return out;
  }
  
  handleFileChange() {
    this.renderPreviews(this.elements.screenshot.files);
  }
  
  renderPreviews(files) {
    this.elements.previews.innerHTML = '';
    
    [...files].forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      const wrap = createElement('div', { style: 'position: relative;' });
      
      const img = createElement('img', {
        src: url,
        style: 'width: 100%; height: 72px; object-fit: cover; border: 1px solid var(--line); border-radius: 6px;'
      });
      
      const del = createElement('button', {
        className: 'btn btn-icon btn-small',
        textContent: '×',
        style: 'position: absolute; top: -6px; right: -6px; background: var(--danger); color: white;'
      });
      
      del.addEventListener('click', () => {
        const dt = new DataTransfer();
        [...this.elements.screenshot.files].forEach((f, i) => {
          if (i !== idx) dt.items.add(f);
        });
        this.elements.screenshot.files = dt.files;
        this.renderPreviews(this.elements.screenshot.files);
      });
      
      wrap.appendChild(img);
      wrap.appendChild(del);
      this.elements.previews.appendChild(wrap);
    });
  }
  
  async handlePaste(e) {
    if (!e.clipboardData) return;
    
    const items = [...e.clipboardData.items].filter(it => it.type.startsWith('image/'));
    if (!items.length) return;
    
    const dt = new DataTransfer();
    [...this.elements.screenshot.files].forEach(f => dt.items.add(f));
    
    for (const item of items) {
      const file = item.getAsFile();
      if (!file) continue;
      dt.items.add(new File([await file.arrayBuffer()], file.name || 'clipboard.png', { 
        type: file.type || 'image/png' 
      }));
    }
    
    this.elements.screenshot.files = dt.files;
    this.renderPreviews(this.elements.screenshot.files);
  }
  
  toggleMenu() {
    const isOpen = this.elements.menu.style.display === 'block';
    this.elements.menu.style.display = isOpen ? 'none' : 'block';
    this.elements.btnMenu.setAttribute('aria-expanded', String(!isOpen));
  }
  
  handleMenuClick(e) {
    const btn = e.target.closest('.menu-item');
    if (!btn) return;
    
    const action = btn.getAttribute('data-action');
    if (action === 'recent') {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/recent.html') });
    } else if (action === 'report') {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/report.html') });
    } else if (action === 'options') {
      chrome.runtime.openOptionsPage();
    }
    
    this.elements.menu.style.display = 'none';
  }
  
  handleOutsideClick(e) {
    if (!this.elements.menu.contains(e.target) && e.target !== this.elements.btnMenu) {
      this.elements.menu.style.display = 'none';
    }
  }
  
  loadRecordForEdit(record, recordIndex) {
    // Fill form with record data
    this.elements.type.value = record.type;
    this.elements.title.value = record.title;
    this.elements.description.value = record.description || '';
    this.elements.url.value = record.url || '';
    
    // Load tags
    this.loadTags();
    
    // Load screenshots if any
    if (record.screenshots && record.screenshots.length > 0) {
      this.renderScreenshotsForEdit(record.screenshots);
    }
    
    // Set edit mode
    this.isEditMode = true;
    this.editRecordIndex = recordIndex;
    
    // Update button text
    this.elements.btnAdd.textContent = this.languageService.translate('btn_update_record');
    
    // Show message
    this.toastService.info(this.languageService.translate('msg_edit_mode'));
  }
  
  renderScreenshotsForEdit(screenshots) {
    this.elements.previews.innerHTML = '';
    
    screenshots.forEach((screenshot, index) => {
      // Check if screenshot has valid data
      if (!screenshot || !screenshot.data || !Array.isArray(screenshot.data)) {
        console.warn('Invalid screenshot data in popup:', screenshot);
        return;
      }
      
      // Convert array of numbers to base64 string using chunked approach
      let base64String = '';
      try {
        const chunkSize = 8192;
        for (let i = 0; i < screenshot.data.length; i += chunkSize) {
          const chunk = screenshot.data.slice(i, i + chunkSize);
          const chunkString = String.fromCharCode.apply(null, chunk);
          base64String += btoa(chunkString);
        }
      } catch (error) {
        console.error('Error converting screenshot to base64 in popup:', error);
        return;
      }
      
      const url = `data:image/png;base64,${base64String}`;
      
      const wrap = createElement('div', { style: 'position: relative;' });
      const img = createElement('img', {
        src: url,
        style: 'width: 100%; height: 80px; object-fit: cover; border-radius: 4px; border: 1px solid var(--line);'
      });
      
      wrap.appendChild(img);
      this.elements.previews.appendChild(wrap);
    });
  }
  
  async updateLanguage() {
    // Update all text content
    await this.refreshSessionTitle();
    this.elements.btnCreateSession.textContent = this.languageService.translate('btn_create_session');
    this.elements.btnCloseSession.textContent = this.languageService.translate('btn_close');
    this.elements.btnAdd.textContent = this.languageService.translate('btn_add_record');
    
    // Update labels
    const labels = document.querySelectorAll('label');
    labels.forEach(label => {
      const forAttr = label.getAttribute('for');
      if (forAttr === 'sessionSelect') label.textContent = this.languageService.translate('select_session');
      if (forAttr === 'type') label.textContent = this.languageService.translate('label_type');
      if (forAttr === 'title') label.textContent = this.languageService.translate('label_title');
      if (forAttr === 'description') label.textContent = this.languageService.translate('label_description');
      if (forAttr === 'url') label.textContent = this.languageService.translate('label_url');
      if (forAttr === 'screenshot') label.textContent = this.languageService.translate('label_screenshot');
      if (forAttr === 'tags') label.textContent = this.languageService.translate('label_tags');
    });
    
    // Update placeholders
    this.elements.title.placeholder = this.languageService.translate('ph_title');
    this.elements.description.placeholder = this.languageService.translate('ph_description');
    this.elements.url.placeholder = this.languageService.translate('ph_url');
    
    // Update menu items
    const menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(item => {
      const action = item.getAttribute('data-action');
      if (action === 'recent') item.textContent = this.languageService.translate('recent_title');
      if (action === 'report') item.textContent = this.languageService.translate('btn_report');
      if (action === 'options') item.textContent = this.languageService.translate('btn_options');
    });
    
    // Update dropzone text
    const dropzoneText = document.querySelector('.dropzone .text');
    if (dropzoneText) {
      dropzoneText.textContent = this.languageService.translate('label_screenshot');
    }
    
    // Update dropzone button
    const dropzoneButton = document.querySelector('#btnPick');
    if (dropzoneButton) {
      dropzoneButton.textContent = this.languageService.translate('btn_select');
    }
    
    // Update elements with data-i18n attributes
    const i18nElements = document.querySelectorAll('[data-i18n]');
    i18nElements.forEach(element => {
      const key = element.getAttribute('data-i18n');
      if (key) {
        element.textContent = this.languageService.translate(key);
      }
    });

    // Ensure session select label and placeholder reflect current language
    const sessionLabel = document.querySelector('label[for="sessionSelect"]');
    if (sessionLabel) {
      sessionLabel.textContent = this.languageService.translate('select_session');
    }
    const sessionSelect = document.getElementById('sessionSelect');
    if (sessionSelect) {
      const firstOption = sessionSelect.querySelector('option[value=""]');
      if (firstOption) {
        firstOption.textContent = `-- ${this.languageService.translate('select_session')} --`;
      }
    }
  }
  
  
  destroy() {
    this.cleanup.forEach(cleanup => cleanup());
    this.languageService.removeListener(() => this.updateLanguage());
  }
}

// Initialize app
const app = new PopupApp();
app.init();
