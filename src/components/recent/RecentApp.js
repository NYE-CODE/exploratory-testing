/**
 * Recent Records Application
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

export class RecentApp {
  constructor() {
    this.storageService = new StorageService();
    this.sessionService = new SessionService(this.storageService);
    this.themeService = new ThemeService();
    this.languageService = new LanguageService();
    this.toastService = new ToastService();
    this.loadingService = new LoadingService();
    this.elements = {};
    this.cleanup = [];
    this.currentSession = null;
    this.currentRecordIndex = 0;
    this.records = [];
    this.allRecords = []; // Все записи без фильтрации
    this.filters = {
      types: [], // Выбранные типы ['bug', 'note', ...]
      tags: [],   // Выбранные теги ['frontend', 'backend', ...]
      dateFrom: '', // Дата начала периода
      dateTo: ''    // Дата окончания периода
    };
    this.searchQuery = ''; // Поисковый запрос
    this.pagination = {
      currentPage: 1,
      pageSize: 10,
      totalPages: 1,
      totalRecords: 0
    };
  }
  
  async init() {
    await this.storageService.initialize();
    await this.sessionService.init();
    await this.themeService.init();
    await this.languageService.init();
    
    this.setupElements();
    this.setupEventListeners();
    
    // Проверяем доступ к папке
    if (!this.storageService.isWorkFolderSelected()) {
      this.showNoFolderMessage();
    } else if (!this.storageService.directoryHandle) {
      // Папка выбрана, но нет доступа - предлагаем восстановить
      await this.requestFolderAccess();
    } else {
      // Все ОК, загружаем сессии
    await this.loadSessions();
    }
    
    this.updateLanguage();
    
    // Listen for language changes
    this.languageService.addListener(() => this.updateLanguage());
    
    // Ensure delete session button is translated on init
    if (this.elements.btnDeleteSession) {
      this.elements.btnDeleteSession.textContent = this.languageService.translate('btn_delete_session');
    }
    
    // Listen for messages to open specific record
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'open-record') {
        this.handleOpenRecordMessage(message);
      }
    });
  }
  
  async handleOpenRecordMessage(message) {
    try {

      
      // Выбираем нужную сессию
      if (message.sessionId && this.elements.sessionSelect.value !== message.sessionId) {
        this.elements.sessionSelect.value = message.sessionId;
        await this.loadSession();
      }
      
      // Открываем запись по индексу
      if (message.recordIndex !== undefined && this.records[message.recordIndex]) {
        setTimeout(() => {
          this.showRecordDetail(message.recordIndex);
        }, 500);
      }
    } catch (error) {

    }
  }
  
  showNoFolderMessage() {
    this.elements.list.innerHTML = `
      <div class="alert alert-warning">
        <p><strong>Рабочая папка не выбрана</strong></p>
        <p>Перейдите в <a href="${chrome.runtime.getURL('src/pages/options.html')}" target="_blank">настройки</a> и выберите папку для хранения сессий.</p>
      </div>
    `;
  }
  
  async requestFolderAccess() {
    this.elements.list.innerHTML = `
      <div class="alert alert-info">
        <p><strong>Требуется доступ к папке</strong></p>
        <p>Рабочая папка была выбрана ранее, но требуется подтвердить доступ.</p>
        <button id="btnGrantAccess" class="btn btn-primary">Подтвердить доступ</button>
      </div>
    `;
    
    const btnGrantAccess = document.getElementById('btnGrantAccess');
    if (btnGrantAccess) {
      btnGrantAccess.addEventListener('click', async () => {
        try {
          btnGrantAccess.textContent = 'Подключение...';
          btnGrantAccess.disabled = true;
          
          await this.storageService.selectWorkFolder();
          
          // Обновляем sessionService с новым handle
          await this.sessionService.init();
          
          // Загружаем сессии
          await this.loadSessions();
          
          this.toastService.success(this.languageService.translate('storage_folder_selected'));
        } catch (error) {

          this.elements.list.innerHTML = `
            <div class="alert alert-danger">
              <p><strong>Ошибка доступа</strong></p>
              <p>${error.message}</p>
              <p>Попробуйте выбрать папку заново в <a href="${chrome.runtime.getURL('src/pages/options.html')}" target="_blank">настройках</a>.</p>
            </div>
          `;
        }
      });
    }
  }
  
  
  setupElements() {
    this.elements = {
      sessionSelect: $('#sessionSelect'),
      sessionInfo: $('#sessionInfo'),
      list: $('#list'),
      detailView: $('#detailView'),
      btnExport: $('#btnExport'),
      btnDeleteSession: $('#btnDeleteSession'),
      filtersSection: $('#filtersSection'),
      searchInput: $('#searchInput'),
      btnClearSearch: $('#btnClearSearch'),
      typeFilters: $('#typeFilters'),
      tagFilters: $('#tagFilters'),
      dateFrom: $('#dateFrom'),
      dateTo: $('#dateTo'),
      btnClearDate: $('#btnClearDate'),
      btnResetFilters: $('#btnResetFilters'),
      filterCount: $('#filterCount'),
      paginationContainer: $('#paginationContainer'),
      pageSize: $('#pageSize'),
      btnFirstPage: $('#btnFirstPage'),
      btnPrevPage: $('#btnPrevPage'),
      btnNextPage: $('#btnNextPage'),
      btnLastPage: $('#btnLastPage'),
      pageInfo: $('#pageInfo'),
      recordsInfo: $('#recordsInfo')
    };
    
    console.log('RecentApp: Elements setup:', {
      sessionSelect: !!this.elements.sessionSelect,
      sessionInfo: !!this.elements.sessionInfo,
      list: !!this.elements.list,
      dateRangePicker: !!this.elements.dateRangePicker,
      filtersSection: !!this.elements.filtersSection
    });
  }
  
  setupEventListeners() {
    this.elements.sessionSelect.addEventListener('change', () => this.loadSession());
    
    if (this.elements.btnDeleteSession) {
      this.elements.btnDeleteSession.addEventListener('click', () => this.confirmDeleteSession());
    }
    
    if (this.elements.btnResetFilters) {
      this.elements.btnResetFilters.addEventListener('click', () => this.resetFilters());
    }
    
    // Search listeners
    if (this.elements.searchInput) {
      this.elements.searchInput.addEventListener('input', () => this.handleSearch());
    }
    
    if (this.elements.btnClearSearch) {
      this.elements.btnClearSearch.addEventListener('click', () => this.clearSearch());
    }
    
    // Date filter listeners
    if (this.elements.dateFrom) {
      this.elements.dateFrom.addEventListener('change', () => this.handleDateFilter());
    }
    
    if (this.elements.dateTo) {
      this.elements.dateTo.addEventListener('change', () => this.handleDateFilter());
    }
    
    if (this.elements.btnClearDate) {
      this.elements.btnClearDate.addEventListener('click', () => this.clearDateFilter());
    }
    
    // Pagination listeners
    if (this.elements.pageSize) {
      this.elements.pageSize.addEventListener('change', () => this.handlePageSizeChange());
    }
    
    if (this.elements.btnFirstPage) {
      this.elements.btnFirstPage.addEventListener('click', () => this.goToPage(1));
    }
    
    if (this.elements.btnPrevPage) {
      this.elements.btnPrevPage.addEventListener('click', () => this.goToPage(this.pagination.currentPage - 1));
    }
    
    if (this.elements.btnNextPage) {
      this.elements.btnNextPage.addEventListener('click', () => this.goToPage(this.pagination.currentPage + 1));
    }
    
    if (this.elements.btnLastPage) {
      this.elements.btnLastPage.addEventListener('click', () => this.goToPage(this.pagination.totalPages));
    }
  }
  
  async loadSessions() {
    try {
      const sessions = await this.sessionService.loadSessions();

      this.renderSessionSelect(sessions);
    } catch (error) {

      // Показываем сообщение пользователю
      this.elements.list.innerHTML = `<p class="muted">Ошибка загрузки сессий: ${error.message}</p>`;
    }
  }
  
  async renderSessionSelect(sessions) {
    this.elements.sessionSelect.innerHTML = '';
    
    if (sessions.length === 0) {
      const option = createElement('option', {
        value: '',
        textContent: this.languageService.translate('msg_no_sessions') || 'Нет доступных сессий'
      });
      this.elements.sessionSelect.appendChild(option);
      this.elements.list.innerHTML = `<p class="muted">Нет доступных сессий. Создайте новую сессию или выберите папку с сессиями в настройках.</p>`;
      return;
    }
    
    sessions.forEach(session => {
      const option = createElement('option', {
        value: session.id,
        textContent: session.title || session.id
      });
      this.elements.sessionSelect.appendChild(option);
    });
    
    // Выбираем текущую активную сессию или первую в списке
    let preferredId = null;
    
    // Приоритет 1: Загружаем ID текущей сессии из storage
    try {
      const currentSessionId = await chrome.storage.local.get('currentSessionId');

      
      if (currentSessionId.currentSessionId) {
        const found = sessions.find(s => s.id === currentSessionId.currentSessionId);
        if (found) {
          preferredId = currentSessionId.currentSessionId;

        } else {

        }
      }
    } catch (error) {

    }
    
    // Приоритет 2: Текущая активная сессия из sessionService
    if (!preferredId && this.sessionService.currentSession && this.sessionService.currentSession.id) {
      const found = sessions.find(s => s.id === this.sessionService.currentSession.id);
      if (found) {
        preferredId = this.sessionService.currentSession.id;

      }
    }
    
    // Приоритет 3: Первая сессия в списке (самая новая)
    if (!preferredId) {
      preferredId = sessions[0].id;

    }
    
    this.elements.sessionSelect.value = preferredId;
    await this.loadSession();
  }
  
  async loadSession() {
    const sessionId = this.elements.sessionSelect.value;

    
    if (!sessionId) {

      return;
    }
    
    try {
      // Show loading skeleton for records list
      this.loadingService.showRecordsList(this.elements.list, 5);
      
      // Simulate loading delay to show skeleton
      await new Promise(resolve => setTimeout(resolve, 300));
      
      this.currentSession = this.sessionService.getSession(sessionId);
      console.log('RecentApp: Current session loaded:', {
        sessionId: this.currentSession?.id,
        title: this.currentSession?.title,
        recordsCount: this.currentSession?.records?.length || 0
      });
      
      if (this.currentSession) {
        this.allRecords = this.currentSession.records || [];
        this.records = [...this.allRecords]; // Копия для фильтрации
        
        console.log('RecentApp: Records loaded:', {
          allRecords: this.allRecords.length,
          records: this.records.length
        });
        
        this.renderSessionInfo();
        this.buildFilters();
        this.renderRecords();
      } else {

        this.loadingService.hide('records-list');
      }
    } catch (error) {

      this.loadingService.hide('records-list');
    }
  }
  
  renderSessionInfo() {
    if (!this.currentSession) return;
    
    const stats = this.sessionService.getSessionStats(this.currentSession.id);
    
    this.elements.sessionInfo.innerHTML = `
      <h3>${this.currentSession.title || 'Untitled Session'}</h3>
      <p>${this.currentSession.description || this.languageService.translate('no_description')}</p>
      <div class="session-stats">
        <div class="stat">
          <span class="stat-label">${this.languageService.translate('total_records')}</span>
          <span class="stat-value">${stats.totalRecords}</span>
        </div>
        <div class="stat">
          <span class="stat-label">${this.languageService.translate('session_created')}</span>
          <span class="stat-value">${new Date(this.currentSession.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
    `;
  }
  
  renderRecords() {


    
    // Hide any loading skeletons first
    this.loadingService.hide('records-list');
    
    this.elements.list.innerHTML = '';
    
    if (this.records.length === 0) {

      this.elements.list.innerHTML = `<p class="muted">${this.languageService.translate('msg_no_records')}</p>`;
      this.elements.paginationContainer.style.display = 'none';
      return;
    }
    
    // Вычисляем пагинацию
    this.updatePagination();
    
    // Получаем записи для текущей страницы
    const startIndex = (this.pagination.currentPage - 1) * this.pagination.pageSize;
    const endIndex = startIndex + this.pagination.pageSize;
    const pageRecords = this.records.slice(startIndex, endIndex);
    
    pageRecords.forEach((record, index) => {
      const recordElement = this.createRecordElement(record, startIndex + index);
      this.elements.list.appendChild(recordElement);
    });
    
    // Показываем пагинацию
    this.renderPagination();
  }
  
  createRecordElement(record, index) {
    const recordCard = createElement('div', {
      className: 'record-card'
    });
    
    const typeIcon = this.getTypeIcon(record.type);
    const tagsHtml = record.tags.map(tag => `<span class="chip">${tag}</span>`).join('');
    
    recordCard.innerHTML = `
      <div class="record-header">
        <div class="record-type-badge">${typeIcon} ${record.type.toUpperCase()}</div>
        <div class="record-actions">
          <button class="btn btn-icon btn-small record-edit" data-index="${index}">✏️</button>
          <button class="btn btn-icon btn-small record-delete" data-index="${index}">🗑️</button>
        </div>
      </div>
      <div class="record-content">
        <h4 class="record-title">${record.title}</h4>
        <div class="record-tags">${tagsHtml}</div>
      </div>
    `;
    
    // Add click handler for record
    recordCard.addEventListener('click', async (e) => {
      if (!e.target.closest('.record-actions')) {
        await this.showRecordDetail(index);
      }
    });
    
    // Add action handlers
    const editBtn = recordCard.querySelector('.record-edit');
    const deleteBtn = recordCard.querySelector('.record-delete');
    
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.editRecord(index);
      });
    }
    
    if (deleteBtn) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteRecord(index);
      });
    }
    
    return recordCard;
  }
  
  getTypeIcon(type) {
    const icons = {
      bug: '🐞',
      note: '📝',
      idea: '💡',
      question: '❓'
    };
    return icons[type] || '📄';
  }
  
  async showRecordDetail(index) {
    const record = this.records[index];
    if (!record) return;
    


    
    this.currentRecordIndex = index;
    this.isEditMode = false; // Режим редактирования выключен по умолчанию

    

    
    const modal = new Modal({
      title: `${this.getTypeIcon(record.type)} ${record.type.toUpperCase()}`,
      content: this.createRecordDetailContent(record, false),
      size: 'large',
      actions: [
        {
          text: this.languageService.translate('btn_copy_to_clipboard'),
          className: 'btn btn-secondary',
          onClick: () => this.copyRecordToClipboard(record)
        },
        {
          text: this.languageService.translate('btn_edit'),
          className: 'btn btn-secondary',
          onClick: () => {


            this.toggleEditMode();
          }
        }
      ],
      onClose: () => this.hideRecordDetail()
    });
    
    modal.render();
    modal.show();
    
    // Show loading skeleton for modal content
    const modalBody = document.querySelector('.modal-body');
    if (modalBody) {
      this.loadingService.showModal(modalBody);
    }
    
    // Add navigation handlers (keyboard only)
    this.setupNavigationHandlers();
    
    // Wait a bit for DOM to be ready, then add click handlers for screenshots
    setTimeout(async () => {
      await this.setupScreenshotClickHandlers(record);
    }, 100);
    
    // Hide loading skeleton after content is loaded
    if (modalBody) {
      this.loadingService.hide('modal-content');
    }
  }
  
  
  setupNavigationHandlers() {
    // Add keyboard navigation
    this.setupKeyboardNavigation();
    
    // Add visual navigation buttons
    this.setupVisualNavigation();
  }
  
  setupKeyboardNavigation() {
    // Remove existing keyboard listener if any
    if (this.keyboardListener) {
      document.removeEventListener('keydown', this.keyboardListener);
    }
    
    // Add new keyboard listener
    this.keyboardListener = (event) => {
      // Only handle navigation if modal is open and not in edit mode
      const modal = document.querySelector('.modal');
      if (!modal || modal.style.display === 'none' || this.isEditMode) {
        return;
      }
      
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.navigateToRecord(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.navigateToRecord(1);
      }
    };
    
    document.addEventListener('keydown', this.keyboardListener);
  }
  
  setupVisualNavigation() {
    // Remove existing navigation buttons if any
    this.removeVisualNavigation();
    
    // Create navigation buttons
    const prevBtn = this.createNavigationButton('prev', '←', () => this.navigateToRecord(-1));
    const nextBtn = this.createNavigationButton('next', '→', () => this.navigateToRecord(1));
    
    // Add buttons to modal
    const modal = document.querySelector('.modal');
    if (modal) {
      modal.appendChild(prevBtn);
      modal.appendChild(nextBtn);
    }
    
    // Update button states
    this.updateNavigationButtons();
  }
  
  createNavigationButton(direction, icon, onClick) {
    const button = document.createElement('button');
    button.className = `nav-btn nav-btn-${direction}`;
    button.innerHTML = icon;
    button.title = direction === 'prev' ? 'Previous record (←)' : 'Next record (→)';
    button.addEventListener('click', onClick);
    return button;
  }
  
  removeVisualNavigation() {
    const existingBtns = document.querySelectorAll('.nav-btn');
    existingBtns.forEach(btn => btn.remove());
  }
  
  updateNavigationButtons() {
    const prevBtn = document.querySelector('.nav-btn-prev');
    const nextBtn = document.querySelector('.nav-btn-next');
    



    
    if (prevBtn) {
      const isDisabled = this.currentRecordIndex <= 0;
      prevBtn.disabled = isDisabled;

    }
    
    if (nextBtn) {
      const isDisabled = this.currentRecordIndex >= this.records.length - 1;
      nextBtn.disabled = isDisabled;

    }
  }
  
  
  async navigateToRecord(direction) {


    
    const newIndex = this.currentRecordIndex + direction;

    
    if (newIndex < 0 || newIndex >= this.records.length) {

      return; // Не выходим за границы
    }
    
    // Если мы в режиме редактирования или есть элементы редактирования, не переключаемся
    if (this.isEditMode) {

      return;
    }

    // Дополнительная проверка на элементы редактирования в DOM
    const titleInput = document.querySelector('.edit-title-input');
    const descriptionTextarea = document.querySelector('.edit-description-textarea');

    if (titleInput || descriptionTextarea) {

      return;
    }

    this.currentRecordIndex = newIndex;
    const record = this.records[this.currentRecordIndex];
    
    // Сбрасываем режим редактирования при навигации
    this.isEditMode = false;

    
    if (record) {

      
      // Show loading skeleton for modal content
      const modalBody = document.querySelector('.modal-body');
      if (modalBody) {
        this.loadingService.showModal(modalBody);
      }
      
      // Simulate loading delay
      await new Promise(resolve => setTimeout(resolve, 150));
      
      // Попробуем полностью пересоздать модальное окно

      
      // Очищаем все модальные окна и backdrop элементы
      const currentModal = document.querySelector('.modal');
      if (currentModal) {
        currentModal.remove();
      }
      
      // Удаляем все backdrop элементы
      const backdrops = document.querySelectorAll('.modal-backdrop');
      backdrops.forEach(backdrop => backdrop.remove());
      

      
      // Создаем новое модальное окно
      const modal = new Modal({
        title: `${this.getTypeIcon(record.type)} ${record.type.toUpperCase()}`,
        content: this.createRecordDetailContent(record, false),
        size: 'large',
        actions: [
          {
            text: this.languageService.translate('btn_copy_to_clipboard'),
            className: 'btn btn-secondary',
            onClick: () => this.copyRecordToClipboard(record)
          },
          {
            text: this.languageService.translate('btn_edit'),
            className: 'btn btn-secondary',
            onClick: () => {

              this.toggleEditMode();
            }
          }
        ],
        onClose: () => this.hideRecordDetail()
      });
      
      modal.render();
      modal.show();
      
      // Переподключаем обработчики навигации
      this.setupNavigationHandlers();
      

      
      // Переустанавливаем обработчики скриншотов
      await this.setupScreenshotClickHandlers(record);
      
      // Update navigation buttons state
      this.updateNavigationButtons();
    }
  }
  
  async setupScreenshotClickHandlers(record) {
    // Проверяем, есть ли уже элементы редактирования - если да, то не обновляем
    const titleInput = document.querySelector('.edit-title-input');
    const descriptionTextarea = document.querySelector('.edit-description-textarea');

    if (titleInput && descriptionTextarea) {

      return;
    }

    try {
      // Сначала очищаем несуществующие скриншоты

      await this.cleanupMissingScreenshots(record);

    } catch (error) {




      // Continue with setup even if cleanup fails
    }
    
    // Handle inline images (old approach)
    const screenshotImages = document.querySelectorAll('.screenshot-img');
    screenshotImages.forEach((img, index) => {
      img.addEventListener('click', () => {
        const dataUrl = img.src;
        this.showScreenshotFullscreen(dataUrl, index);
      });
    });
    
    // Handle placeholder images (new approach)
    const screenshotPlaceholders = document.querySelectorAll('.screenshot-placeholder');

    
    screenshotPlaceholders.forEach(async (placeholder, index) => {
      const screenshotPath = placeholder.getAttribute('data-path');

      
      placeholder.addEventListener('click', () => {
        this.loadAndShowScreenshot(screenshotPath, index);
      });
      
      // Load image in background
      try {
        await this.loadScreenshotPreview(placeholder, screenshotPath, index);
      } catch (error) {

        // Show error placeholder
        placeholder.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--danger);">❌ Error loading screenshot</div>';
        placeholder.classList.remove('screenshot-placeholder');
      }
    });
    
    // Handle delete buttons
    const deleteButtons = document.querySelectorAll('.btn-delete-screenshot');
    deleteButtons.forEach(button => {
      button.addEventListener('click', async (e) => {
        e.stopPropagation(); // Предотвращаем открытие изображения
        const screenshotIndex = parseInt(button.getAttribute('data-screenshot-index'), 10);
        await this.deleteScreenshot(record, screenshotIndex);
      });
    });
  }
  
  async cleanupMissingScreenshots(record) {
    if (!record.screenshots || record.screenshots.length === 0) return;
    



    
    const validScreenshots = [];
    const missingScreenshots = [];
    
    for (let i = 0; i < record.screenshots.length; i++) {
      const screenshotPath = record.screenshots[i];
      const pathString = typeof screenshotPath === 'string' ? screenshotPath : String(screenshotPath);
      
      try {
        // Проверяем существование файла
        const parts = pathString.split('/');
        const filename = parts.pop();
        const subdirs = parts;
        


        
        let currentDir = await this.storageService.directoryHandle.getDirectoryHandle(this.currentSession.id);
        
        for (const subdir of subdirs) {
          if (subdir) {

            currentDir = await currentDir.getDirectoryHandle(subdir);
          }
        }
        
        // Пытаемся получить файл

        await currentDir.getFileHandle(filename);
        validScreenshots.push(screenshotPath);

      } catch (error) {





        
        // Don't mark as missing if it's a permission error - just skip validation
        if (error.name === 'NotAllowedError' || error.name === 'SecurityError' || error.name === 'DOMException') {

          validScreenshots.push(screenshotPath);
        } else {
          missingScreenshots.push(screenshotPath);

        }
      }
    }
    
    // Если есть несуществующие скриншоты, обновляем запись
    if (missingScreenshots.length > 0) {

      
      // Обновляем запись в сессии
      const recordIndex = this.currentSession.records.findIndex(r => r.id === record.id);
      if (recordIndex !== -1) {
        this.currentSession.records[recordIndex].screenshots = validScreenshots;
        this.currentSession.updatedAt = new Date().toISOString();
        
        // Сохраняем изменения
        await this.sessionService.saveSessions();

        
        // Если все скриншоты удалены, скрываем секцию Screenshots
        if (validScreenshots.length === 0) {
          this.hideScreenshotsSection();
        }
      }
    }
  }
  
  hideScreenshotsSection() {
    const screenshotsSection = document.querySelector('.record-screenshots');
    if (screenshotsSection) {
      screenshotsSection.style.display = 'none';

    }
  }
  
  async loadScreenshotPreview(placeholder, screenshotPath, index) {
    try {




      
      const pathString = typeof screenshotPath === 'string' ? screenshotPath : String(screenshotPath);

      // Read file directly from user's folder
      if (!this.storageService.directoryHandle) {

        throw new Error('No directory handle - please select a work folder in settings');
      }
      
      if (!this.currentSession) {

        throw new Error('No current session');
      }
      
      // Parse path: "screenshots/filename.jpg" -> directory="screenshots", filename="filename.jpg"
      const parts = pathString.split('/');
      const filename = parts.pop(); // Last part is filename
      const subdirs = parts; // Remaining parts are subdirectories
      

      
      // Navigate to session directory
      let currentDir;
      try {
        currentDir = await this.storageService.directoryHandle.getDirectoryHandle(this.currentSession.id);
      } catch (dirError) {

        throw new Error(`Session directory not found: ${this.currentSession.id}`);
      }
      
      // Navigate through subdirectories
      for (const subdir of subdirs) {
        if (subdir) { // Skip empty strings
          try {
            currentDir = await currentDir.getDirectoryHandle(subdir);
          } catch (subdirError) {

            throw new Error(`Subdirectory not found: ${subdir}`);
          }
        }
      }
      
      // Get file
      let fileHandle, file;
      try {

        fileHandle = await currentDir.getFileHandle(filename);

        file = await fileHandle.getFile();

      } catch (fileError) {





        
        // If it's a permission error, show a placeholder instead of hiding
        if (fileError.name === 'NotAllowedError' || fileError.name === 'SecurityError' || fileError.name === 'DOMException') {

          placeholder.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--muted);">🔒 Screenshot (permission required)</div>';
          placeholder.classList.remove('screenshot-placeholder');
          return;
        }
        
        // Файл не найден - скрываем скриншот
        placeholder.style.display = 'none';

        return;
      }

      const arrayBuffer = await file.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);


      // Guess mime type by extension
      const lower = filename.toLowerCase();
      let mime = 'image/png';
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mime = 'image/jpeg';
      else if (lower.endsWith('.webp')) mime = 'image/webp';
      else if (lower.endsWith('.gif')) mime = 'image/gif';


      // Convert to base64 in chunks to avoid stack overflow

      let base64 = '';
      const chunkSize = 8192; // Process 8KB at a time
      for (let i = 0; i < uint8Array.length; i += chunkSize) {
        const chunk = uint8Array.subarray(i, i + chunkSize);
        base64 += String.fromCharCode.apply(null, chunk);
      }
      const base64Encoded = btoa(base64);
      const dataUrl = `data:${mime};base64,${base64Encoded}`;


      placeholder.innerHTML = `<img src="${dataUrl}" alt="Screenshot ${index + 1}" class="screenshot-img" style="width: 100%; height: 100%; object-fit: cover; border-radius: 4px;" />`;
      placeholder.classList.remove('screenshot-placeholder');

      placeholder.classList.add('screenshot-img');
    } catch (error) {

      console.error('Error details:', {
        name: error.name,
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      placeholder.innerHTML = '<span style="color: var(--danger);">Ошибка загрузки</span>';
      this.toastService.error(this.languageService.translate('error_screenshot_load').replace('{msg}', error.message || error.name));
    }
  }
  
  async loadAndShowScreenshot(screenshotPath, index) {
    try {

      
      const pathString = typeof screenshotPath === 'string' ? screenshotPath : String(screenshotPath);

      if (!this.storageService.directoryHandle) {
        throw new Error('No directory handle - please select a work folder in settings');
      }
      
      if (!this.currentSession) {
        throw new Error('No current session');
      }
      
      // Parse path: "screenshots/filename.jpg" -> directory="screenshots", filename="filename.jpg"
      const parts = pathString.split('/');
      const filename = parts.pop(); // Last part is filename
      const subdirs = parts; // Remaining parts are subdirectories
      
      // Navigate to session directory
      let currentDir;
      try {
        currentDir = await this.storageService.directoryHandle.getDirectoryHandle(this.currentSession.id);
      } catch (dirError) {

        throw new Error(`Session directory not found: ${this.currentSession.id}`);
      }
      
      // Navigate through subdirectories
      for (const subdir of subdirs) {
        if (subdir) { // Skip empty strings
          try {
            currentDir = await currentDir.getDirectoryHandle(subdir);
          } catch (subdirError) {

            throw new Error(`Subdirectory not found: ${subdir}`);
          }
        }
      }
      
      // Get file
      let fileHandle, file;
      try {
        fileHandle = await currentDir.getFileHandle(filename);
        file = await fileHandle.getFile();
      } catch (fileError) {

        throw new Error(`File not found: ${filename}`);
      }
      const arrayBuffer = await file.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);

      const lower = filename.toLowerCase();
      let mime = 'image/png';
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mime = 'image/jpeg';
      else if (lower.endsWith('.webp')) mime = 'image/webp';
      else if (lower.endsWith('.gif')) mime = 'image/gif';

      // Convert to base64 in chunks to avoid stack overflow
      let base64 = '';
      const chunkSize = 8192; // Process 8KB at a time
      for (let i = 0; i < uint8Array.length; i += chunkSize) {
        const chunk = uint8Array.subarray(i, i + chunkSize);
        base64 += String.fromCharCode.apply(null, chunk);
      }
      const base64Encoded = btoa(base64);
      const dataUrl = `data:${mime};base64,${base64Encoded}`;

      this.showScreenshotFullscreen(dataUrl, index);
    } catch (error) {

      console.error('Error details:', {
        name: error.name,
        message: error.message,
        code: error.code,
        stack: error.stack
      });
      this.toastService.error(this.languageService.translate('error_screenshot_load').replace('{msg}', error.message || error.name));
    }
  }
  
  showScreenshotFullscreen(imageUrl, index) {
    const modal = new Modal({
      title: `Скриншот ${index + 1}`,
      content: `
        <div class="screenshot-fullscreen">
          <div class="screenshot-zoom-controls">
            <button class="btn-zoom-out" title="Уменьшить">−</button>
            <span class="zoom-level">100%</span>
            <button class="btn-zoom-in" title="Увеличить">+</button>
            <button class="btn-zoom-reset" title="Сбросить зум">⌂</button>
          </div>
          <img src="${imageUrl}" alt="Screenshot ${index + 1}" class="screenshot-fullscreen-img" />
        </div>
      `,
      size: 'large',
      showCloseButton: true,
      onClose: () => this.hideScreenshotFullscreen()
    });
    
    modal.render();
    modal.show();
    
    // Добавляем обработчики зума
    this.setupZoomControls();
  }
  
  setupZoomControls() {
    const img = document.querySelector('.screenshot-fullscreen-img');
    const zoomOutBtn = document.querySelector('.btn-zoom-out');
    const zoomInBtn = document.querySelector('.btn-zoom-in');
    const zoomResetBtn = document.querySelector('.btn-zoom-reset');
    const zoomLevelSpan = document.querySelector('.zoom-level');
    
    if (!img || !zoomOutBtn || !zoomInBtn || !zoomResetBtn || !zoomLevelSpan) {

      return;
    }
    
    let currentZoom = 1;
    let currentTranslateX = 0;
    let currentTranslateY = 0;
    const minZoom = 0.1;
    const maxZoom = 5;
    const zoomStep = 0.2;
    
    // Переменные для перетаскивания
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let startTranslateX = 0;
    let startTranslateY = 0;
    
    const updateTransform = () => {
      // Корректируем позицию при изменении зума
      const maxTranslate = 200;
      const zoomFactor = Math.max(0, currentZoom - 1);
      const maxDistance = maxTranslate * zoomFactor;
      
      // Ограничиваем текущую позицию
      if (Math.abs(currentTranslateX) > maxDistance) {
        currentTranslateX = currentTranslateX > 0 ? maxDistance : -maxDistance;
      }
      
      if (Math.abs(currentTranslateY) > maxDistance) {
        currentTranslateY = currentTranslateY > 0 ? maxDistance : -maxDistance;
      }
      
      img.style.transform = `scale(${currentZoom}) translate(${currentTranslateX}px, ${currentTranslateY}px)`;
      zoomLevelSpan.textContent = `${Math.round(currentZoom * 100)}%`;
      
      // Отключаем кнопки при достижении лимитов
      zoomOutBtn.disabled = currentZoom <= minZoom;
      zoomInBtn.disabled = currentZoom >= maxZoom;
    };
    
    // Обработчики зума
    zoomOutBtn.addEventListener('click', () => {
      if (currentZoom > minZoom) {
        currentZoom = Math.max(minZoom, currentZoom - zoomStep);
        updateTransform();
      }
    });
    
    zoomInBtn.addEventListener('click', () => {
      if (currentZoom < maxZoom) {
        currentZoom = Math.min(maxZoom, currentZoom + zoomStep);
        updateTransform();
      }
    });
    
    zoomResetBtn.addEventListener('click', () => {
      currentZoom = 1;
      currentTranslateX = 0;
      currentTranslateY = 0;
      updateTransform();
    });
    
    // Обработчики перетаскивания
    const handleMouseDown = (e) => {
      if (currentZoom <= 1) return; // Перетаскивание только при зуме > 100%
      
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startTranslateX = currentTranslateX;
      startTranslateY = currentTranslateY;
      
      img.classList.add('dragging');
      e.preventDefault();
    };
    
    const handleMouseMove = (e) => {
      if (!isDragging) return;
      
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;
      
      let newTranslateX = startTranslateX + deltaX;
      let newTranslateY = startTranslateY + deltaY;
      
      // Ограничиваем перемещение в зависимости от зума
      const maxTranslate = 200; // Максимальное расстояние от центра
      const zoomFactor = Math.max(0, currentZoom - 1); // Фактор зума (0 при 100%, больше при увеличении)
      const maxDistance = maxTranslate * zoomFactor;
      
      // Ограничиваем по X
      if (Math.abs(newTranslateX) > maxDistance) {
        newTranslateX = newTranslateX > 0 ? maxDistance : -maxDistance;
      }
      
      // Ограничиваем по Y
      if (Math.abs(newTranslateY) > maxDistance) {
        newTranslateY = newTranslateY > 0 ? maxDistance : -maxDistance;
      }
      
      currentTranslateX = newTranslateX;
      currentTranslateY = newTranslateY;
      
      updateTransform();
    };
    
    const handleMouseUp = () => {
      if (isDragging) {
        isDragging = false;
        img.classList.remove('dragging');
      }
    };
    
    // Добавляем обработчики событий
    img.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    
    // Обработчики для сенсорных устройств
    const handleTouchStart = (e) => {
      if (currentZoom <= 1) return;
      
      isDragging = true;
      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      startTranslateX = currentTranslateX;
      startTranslateY = currentTranslateY;
      
      img.classList.add('dragging');
      e.preventDefault();
    };
    
    const handleTouchMove = (e) => {
      if (!isDragging) return;
      
      const touch = e.touches[0];
      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;
      
      let newTranslateX = startTranslateX + deltaX;
      let newTranslateY = startTranslateY + deltaY;
      
      // Ограничиваем перемещение в зависимости от зума
      const maxTranslate = 200; // Максимальное расстояние от центра
      const zoomFactor = Math.max(0, currentZoom - 1); // Фактор зума (0 при 100%, больше при увеличении)
      const maxDistance = maxTranslate * zoomFactor;
      
      // Ограничиваем по X
      if (Math.abs(newTranslateX) > maxDistance) {
        newTranslateX = newTranslateX > 0 ? maxDistance : -maxDistance;
      }
      
      // Ограничиваем по Y
      if (Math.abs(newTranslateY) > maxDistance) {
        newTranslateY = newTranslateY > 0 ? maxDistance : -maxDistance;
      }
      
      currentTranslateX = newTranslateX;
      currentTranslateY = newTranslateY;
      
      updateTransform();
      e.preventDefault();
    };
    
    const handleTouchEnd = () => {
      if (isDragging) {
        isDragging = false;
        img.classList.remove('dragging');
      }
    };
    
    img.addEventListener('touchstart', handleTouchStart, { passive: false });
    img.addEventListener('touchmove', handleTouchMove, { passive: false });
    img.addEventListener('touchend', handleTouchEnd);
    
    // Инициализация
    updateTransform();
  }
  
  hideScreenshotFullscreen() {
    // Modal will be automatically destroyed
  }
  
  
  createRecordDetailContent(record, isEditMode = false) {



    
    // Try to use inline data URLs first (only if they are valid, not null)
    const hasValidDataUrls = record.screenshotDataUrls && 
                             record.screenshotDataUrls.length > 0 && 
                             record.screenshotDataUrls.some(url => url !== null && url !== undefined);
    
    if (hasValidDataUrls) {

      const screenshotsHtml = record.screenshotDataUrls
        .map((dataUrl, index) => {
          if (!dataUrl) {

            return '';
          }

      return `
            <div class="screenshot-wrapper" data-screenshot-index="${index}">
              <img src="${dataUrl}" alt="Screenshot ${index + 1}" class="screenshot-img" data-index="${index}" style="width: 100%; height: 100px; object-fit: cover; border-radius: 4px; cursor: pointer;" />
              ${isEditMode ? '<button class="btn-delete-screenshot" data-screenshot-index="' + index + '" title="Удалить скриншот">×</button>' : ''}
            </div>
          `;
        })
        .filter(html => html !== '')
        .join('');
      
    const html = `
        <div class="record-detail">
          <div class="record-detail-header">
          <div class="record-tags-header">
            ${record.tags.length > 0 ? record.tags.map(tag => `<span class="chip">${tag}</span>`).join('') : ''}
          </div>
          <div class="record-date">${new Date(record.timestamp).toLocaleString()}</div>
        </div>
        <div class="record-detail-content">
          <h3>${record.title}</h3>
          <p>${record.description || ''}</p>
          ${record.url ? `<p><strong>URL:</strong> <a href="${record.url}" target="_blank">${record.url}</a></p>` : ''}
        </div>
        ${screenshotsHtml ? `
          <div class="record-screenshots">
            <strong>${this.languageService.translate('screenshots')}:</strong>
            <div class="screenshots-grid">${screenshotsHtml}</div>
          </div>
        ` : ''}
        </div>
      `;
    


    
    return html;
    }
    
    // Fallback to file system approach

    if (!record.screenshots || record.screenshots.length === 0) {

    }
    
    const screenshotsHtml = (record.screenshots || []).map((screenshotItem, index) => {
      // screenshotItem might be a string path or an object
      let screenshotPath;
      if (typeof screenshotItem === 'string') {
        screenshotPath = screenshotItem;
      } else if (screenshotItem && typeof screenshotItem === 'object') {
        // If it's an object, try to get the path
        screenshotPath = screenshotItem.path || screenshotItem.name || String(screenshotItem);
      } else {
        screenshotPath = String(screenshotItem);
      }
      

      
      // We'll create a placeholder that loads the image via background script
      return `
        <div class="screenshot-wrapper" data-screenshot-index="${index}">
          <div class="screenshot-placeholder" data-index="${index}" data-path="${screenshotPath}" style="background: var(--muted); border: 1px solid var(--line); height: 100px; display: flex; align-items: center; justify-content: center; border-radius: 4px; cursor: pointer;">
        <span style="color: var(--text);">Загрузка изображения...</span>
          </div>
          ${isEditMode ? '<button class="btn-delete-screenshot" data-screenshot-index="' + index + '" title="Удалить скриншот">×</button>' : ''}
        </div>
      `;
    }).join('');
    
    return `
      <div class="record-detail">
        <div class="record-detail-header">
          <div class="record-tags-header">
            ${record.tags.length > 0 ? record.tags.map(tag => `<span class="chip">${tag}</span>`).join('') : ''}
          </div>
          <div class="record-date">${new Date(record.timestamp).toLocaleString()}</div>
        </div>
        
        <div class="record-detail-content">
          <h3>${record.title}</h3>
          <p>${record.description || ''}</p>
          
          ${record.url ? `<p><strong>URL:</strong> <a href="${record.url}" target="_blank">${record.url}</a></p>` : ''}
          
          ${screenshotsHtml ? `
            <div class="record-screenshots">
              <strong>${this.languageService.translate('screenshots')}:</strong>
              <div class="screenshots-grid">${screenshotsHtml}</div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
  
  hideRecordDetail() {
    // Удаляем обработчик вставки из буфера обмена, если он был добавлен
    if (this.handleScreenshotPaste) {
      document.removeEventListener('paste', this.handleScreenshotPaste);
      this.handleScreenshotPaste = null;
    }
    
    // Удаляем обработчик клавиатуры
    if (this.keyboardListener) {
      document.removeEventListener('keydown', this.keyboardListener);
      this.keyboardListener = null;
    }
    
    // Remove visual navigation buttons
    this.removeVisualNavigation();
    
    // Очищаем все модальные окна и backdrop элементы
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => modal.remove());
    
    const backdrops = document.querySelectorAll('.modal-backdrop');
    backdrops.forEach(backdrop => backdrop.remove());
    

    
    // Очищаем массив новых скриншотов
    this.newScreenshots = [];
  }
  
  async copyRecordToClipboard(record) {
    try {
      // Формируем текст для копирования (без даты)
      const recordText = `
${this.getTypeIcon(record.type)} ${record.type.toUpperCase()}

${record.title}

${record.description || ''}

${record.url ? `URL: ${record.url}` : ''}

${record.tags.length > 0 ? `Теги: ${record.tags.join(', ')}` : ''}
      `.trim();
      
      // Копируем в буфер обмена
      await navigator.clipboard.writeText(recordText);
      
      this.toastService.success(this.languageService.translate('msg_copied_to_clipboard'));

    } catch (error) {

      this.toastService.error(this.languageService.translate('msg_error_copy'));
    }
  }
  
  async toggleEditMode() {



    
    // Получаем актуальную запись из массива
    const record = this.records[this.currentRecordIndex];


    
    if (!record) {

      return;
    }
    
    // Проверяем, есть ли уже элементы редактирования в DOM
    const titleInput = document.querySelector('.edit-title-input');
    const descriptionTextarea = document.querySelector('.edit-description-textarea');
    const isCurrentlyEditing = titleInput || descriptionTextarea;
    

    
    // Если мы уже в режиме редактирования, сохраняем и выходим
    if (isCurrentlyEditing && this.isEditMode) {

      this.isEditMode = false;
      await this.exitEditMode(record);
      
      // Закрываем текущее модальное окно
      this.hideRecordDetail();
      
      // Открываем новое модальное окно в режиме просмотра
      await this.showRecordDetail(this.currentRecordIndex);
      return;
    }
    
    // Если мы не в режиме редактирования, входим в режим редактирования
    if (!this.isEditMode) {

      
      // Закрываем текущее модальное окно
      this.hideRecordDetail();
      
      // Открываем новое модальное окно в режиме редактирования
      await this.editRecord(this.currentRecordIndex);
      return;
    }
  }
  
  replaceElementsWithInputs(record, titleElement, descriptionElement, tagsHeader) {



    // Проверяем, есть ли уже элементы редактирования - если да, то выходим
    const existingTitleInput = document.querySelector('.edit-title-input');
    const existingDescriptionTextarea = document.querySelector('.edit-description-textarea');

    if (existingTitleInput && existingDescriptionTextarea) {

      return;
    }

    // Заменяем заголовок на input
    if (titleElement) {

      const input = createElement('input', {
        type: 'text',
        className: 'edit-title-input',
        value: record.title,
        style: 'width: 100%; font-size: 18px; font-weight: 600; padding: 8px; border: 2px solid var(--accent); border-radius: 4px; background: var(--bg); color: var(--text);'
      });
      titleElement.replaceWith(input);
      input.focus();
    }

    // Заменяем описание на textarea
    if (descriptionElement) {

      const textarea = createElement('textarea', {
        className: 'edit-description-textarea',
        rows: 5,
        value: record.description || '',
        style: 'width: 100%; padding: 8px; border: 2px solid var(--accent); border-radius: 4px; background: var(--bg); color: var(--text); resize: vertical;'
      });
      descriptionElement.replaceWith(textarea);
    }

    // Заменяем теги на редактор тегов
    if (tagsHeader) {

      this.renderEditableTags(record, tagsHeader);
    }


    
    // Verify that elements were actually replaced
    const titleInput = document.querySelector('.edit-title-input');
    const descriptionTextarea = document.querySelector('.edit-description-textarea');

    
    if (titleInput) {


    }
  }
  
  async enterEditMode(record) {


    // Проверяем, есть ли уже элементы редактирования - если да, то выходим
    const existingTitleInput = document.querySelector('.edit-title-input');
    const existingDescriptionTextarea = document.querySelector('.edit-description-textarea');

    if (existingTitleInput && existingDescriptionTextarea) {

      return;
    }

    // Находим элементы для редактирования
    let titleElement = document.querySelector('.record-detail-content h3');
    let descriptionElement = document.querySelector('.record-detail-content p');
    let tagsHeader = document.querySelector('.record-detail-header .record-tags-header');






    
    // If elements are not found, try to refresh the modal content first
    if (!titleElement || !descriptionElement) {

      const modalBody = document.querySelector('.modal-body');
      if (modalBody) {
        // Проверяем еще раз, не появились ли элементы редактирования
        const checkTitleInput = document.querySelector('.edit-title-input');
        const checkDescriptionTextarea = document.querySelector('.edit-description-textarea');

        if (checkTitleInput && checkDescriptionTextarea) {

          return;
        }

        modalBody.innerHTML = this.createRecordDetailContent(record);
        await this.setupScreenshotClickHandlers(record);
        
        // Try to find elements again
        const newTitleElement = document.querySelector('.record-detail-content h3');
        const newDescriptionElement = document.querySelector('.record-detail-content p');
        const newTagsHeader = document.querySelector('.record-detail-header .record-tags-header');
        

        
        if (newTitleElement && newDescriptionElement) {
          // Use the new elements
          titleElement = newTitleElement;
          descriptionElement = newDescriptionElement;
          tagsHeader = newTagsHeader;
          
          // Now replace the elements with inputs

          this.replaceElementsWithInputs(record, titleElement, descriptionElement, tagsHeader);

          return; // Exit early since we've handled the replacement
        } else {

          // Try one more time with a longer delay
          setTimeout(() => {
            const finalTitleElement = document.querySelector('.record-detail-content h3');
            const finalDescriptionElement = document.querySelector('.record-detail-content p');
            const finalTagsHeader = document.querySelector('.record-detail-header .record-tags-header');
            
            if (finalTitleElement && finalDescriptionElement) {

              // Proceed with editing using these elements
              this.replaceElementsWithInputs(record, finalTitleElement, finalDescriptionElement, finalTagsHeader);
            } else {

            }
          }, 200);
          return; // Exit early, the setTimeout will handle the rest
        }
      }
    }
    
    // Заменяем заголовок на input
    if (titleElement) {
      const input = createElement('input', {
        type: 'text',
        className: 'edit-title-input',
        value: record.title,
        style: 'width: 100%; font-size: 18px; font-weight: 600; padding: 8px; border: 2px solid var(--accent); border-radius: 4px; background: var(--bg); color: var(--text);'
      });
      titleElement.replaceWith(input);
      input.focus();
    }
    
    // Заменяем описание на textarea
    if (descriptionElement) {
      const textarea = createElement('textarea', {
        className: 'edit-description-textarea',
        rows: 5,
        style: 'width: 100%; padding: 8px; border: 2px solid var(--line); border-radius: 4px; background: var(--bg); color: var(--text); font-family: inherit; font-size: 14px; resize: vertical;'
      });
      textarea.value = record.description || '';
      descriptionElement.replaceWith(textarea);
    }
    
    // Заменяем теги на редактируемый список
    if (tagsHeader) {
      await this.renderEditableTags(record, tagsHeader);
    } else {
      // Если тегов не было, создаем контейнер
      const recordHeader = document.querySelector('.record-detail-header');
      if (recordHeader) {
        await this.renderEditableTags(record, recordHeader, true);
      }
    }
    
    // Добавляем секцию для загрузки новых скриншотов
    this.addScreenshotUploadSection();
    
    // Обновляем кнопку в футере
    const editButton = document.querySelector('.modal-footer button:last-child');
    if (editButton) {
      editButton.textContent = this.languageService.translate('btn_save');
      editButton.className = 'btn btn-primary';
    }
  }
  
  addScreenshotUploadSection() {
    // Проверяем, не добавлена ли уже секция загрузки
    if (document.querySelector('.screenshot-upload-section')) {

      return;
    }
    
    // Инициализируем массив для новых скриншотов
    this.newScreenshots = [];
    
    // Находим секцию со скриншотами
    let screenshotsSection = document.querySelector('.record-screenshots');
    
    // Если секции нет, создаем её
    if (!screenshotsSection) {
      const recordContent = document.querySelector('.record-detail-content');
      if (!recordContent) return;
      
      screenshotsSection = createElement('div', {
        className: 'record-screenshots',
        style: 'margin-top: 16px;'
      });
      recordContent.appendChild(screenshotsSection);
    }
    
    // Создаем секцию для загрузки (используем структуру из popup.html)
    const uploadSection = createElement('div', {
      className: 'screenshot-upload-section',
      style: 'margin-top: 20px;'
    });
    
    // Заголовок
    const uploadTitle = createElement('label', {
      style: 'display: block; font-weight: 600; margin-bottom: 8px; color: var(--text);',
      textContent: this.languageService.translate('label_screenshot')
    });
    
    // Скрытый input для файлов
    const fileInput = createElement('input', {
      type: 'file',
      accept: 'image/*',
      multiple: true,
      className: 'edit-screenshot-input',
      style: 'display: none;'
    });
    
    // Зона drag & drop (как в popup.html)
    const dropZone = createElement('div', {
      className: 'dropzone'
    });
    
    const dropZoneText = createElement('div', {
      className: 'text',
      textContent: this.languageService.translate('drag_drop_text')
    });
    
    const btnPick = createElement('button', {
      type: 'button',
      className: 'btn',
      textContent: this.languageService.translate('btn_select') || 'Выбрать'
    });
    
    dropZone.appendChild(dropZoneText);
    dropZone.appendChild(btnPick);
    
    // Контейнер для превью новых скриншотов (как в popup.html)
    const previewContainer = createElement('div', {
      className: 'previews-grid',
      style: 'margin-top: 12px;'
    });
    
    // Обработчики событий
    const openFileDialog = () => fileInput.click();
    
    dropZone.addEventListener('click', openFileDialog);
    btnPick.addEventListener('click', (e) => {
      e.stopPropagation();
      openFileDialog();
    });
    
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });
    
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
      this.handleNewScreenshots(files, previewContainer, fileInput);
    });
    
    fileInput.addEventListener('change', () => {
      const files = [...fileInput.files];
      this.handleNewScreenshots(files, previewContainer, fileInput);
    });
    
    // Обработчик вставки из буфера обмена
    document.addEventListener('paste', this.handleScreenshotPaste = async (e) => {
      if (!e.clipboardData) return;
      const items = [...e.clipboardData.items].filter(it => it.type.startsWith('image/'));
      if (!items.length) return;
      
      const files = [];
      for (const item of items) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
      
      if (files.length > 0) {
        this.handleNewScreenshots(files, previewContainer, fileInput);
      }
    });
    
    uploadSection.appendChild(uploadTitle);
    uploadSection.appendChild(dropZone);
    uploadSection.appendChild(fileInput);
    uploadSection.appendChild(previewContainer);
    
    screenshotsSection.appendChild(uploadSection);
  }
  
  async handleNewScreenshots(files, previewContainer, fileInput) {


    
    // Создаем новый DataTransfer только с новыми файлами
    const dt = new DataTransfer();
    
    // Добавляем только новые файлы (не дублируем существующие)
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        // Проверяем, что файл еще не добавлен
        const isDuplicate = [...fileInput.files].some(existingFile => 
          existingFile.name === file.name && existingFile.size === file.size
        );
        
        if (!isDuplicate) {
          dt.items.add(file);

        } else {

        }
      }
    }
    
    // Если есть новые файлы, добавляем их к существующим
    if (dt.files.length > 0) {
      const combinedDt = new DataTransfer();
      
      // Добавляем существующие файлы
      if (fileInput.files) {
        [...fileInput.files].forEach(f => combinedDt.items.add(f));
      }
      
      // Добавляем новые файлы
      [...dt.files].forEach(f => combinedDt.items.add(f));
      
      // Обновляем fileInput
      fileInput.files = combinedDt.files;
      

    }
    
    // Обновляем массив новых скриншотов
    this.newScreenshots = [...fileInput.files];
    
    // Перерисовываем превью
    this.renderNewScreenshotPreviews(previewContainer, fileInput);
  }
  
  renderNewScreenshotPreviews(previewContainer, fileInput) {
    previewContainer.innerHTML = '';
    
    [...fileInput.files].forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      const wrapper = createElement('div', {
        style: 'position: relative;'
      });
      
      const img = createElement('img', {
        src: url,
        style: 'width: 100%; height: 72px; object-fit: cover; border: 1px solid var(--line); border-radius: 6px;'
      });
      
      const deleteBtn = createElement('button', {
        className: 'btn btn-icon btn-small',
        textContent: '×',
        style: 'position: absolute; top: -6px; right: -6px; background: var(--danger); color: white;'
      });
      
      deleteBtn.addEventListener('click', () => {
        const dt = new DataTransfer();
        [...fileInput.files].forEach((f, i) => {
          if (i !== idx) dt.items.add(f);
        });
        fileInput.files = dt.files;
        this.newScreenshots = [...fileInput.files];
        this.renderNewScreenshotPreviews(previewContainer, fileInput);
      });
      
      wrapper.appendChild(img);
      wrapper.appendChild(deleteBtn);
      previewContainer.appendChild(wrapper);
    });
  }
  
  async renderEditableTags(record, container, insertMode = false) {
    // Получаем все доступные теги из настроек
    const settings = await chrome.storage.local.get('settings');
    const allTags = settings.settings?.tags || ["frontend", "backend", "ui", "security", "performance"];
    

    
    // Создаем контейнер для тегов
    const tagsEditor = createElement('div', {
      className: 'tags-editor',
      style: 'display: flex; flex-wrap: wrap; gap: 6px;'
    });
    
    allTags.forEach(tag => {
      const isSelected = record.tags && record.tags.includes(tag);

      
      const tagChip = createElement('div', {
        className: `chip tag-chip ${isSelected ? 'selected' : ''}`,
        'data-tag': tag,
        textContent: tag,
        style: `cursor: pointer; transition: all 0.2s ease; ${isSelected ? 'background: var(--accent); color: white; border: 2px solid var(--accent);' : 'border: 2px solid var(--line);'}`
      });
      
      tagChip.addEventListener('click', () => {
        tagChip.classList.toggle('selected');
        if (tagChip.classList.contains('selected')) {
          tagChip.style.background = 'var(--accent)';
          tagChip.style.color = 'white';
          tagChip.style.border = '2px solid var(--accent)';
        } else {
          tagChip.style.background = '';
          tagChip.style.color = '';
          tagChip.style.border = '2px solid var(--line)';
        }
      });
      
      tagsEditor.appendChild(tagChip);
    });
    
    if (insertMode) {
      container.insertBefore(tagsEditor, container.firstChild);
    } else {
      container.replaceWith(tagsEditor);
    }
  }
  
  exitEditMode(record) {

    
    // Получаем новые значения
    const titleInput = document.querySelector('.edit-title-input');
    const descriptionTextarea = document.querySelector('.edit-description-textarea');
    

    
    const newTitle = titleInput?.value || record.title;
    const newDescription = descriptionTextarea?.value || record.description;
    
    // Получаем выбранные теги
    const selectedTagChips = document.querySelectorAll('.tag-chip.selected');
    const newTags = Array.from(selectedTagChips).map(chip => chip.getAttribute('data-tag'));
    


    
    // Удаляем обработчик вставки из буфера обмена
    if (this.handleScreenshotPaste) {
      document.removeEventListener('paste', this.handleScreenshotPaste);
      this.handleScreenshotPaste = null;
    }
    
    // Сохраняем новые скриншоты перед очисткой
    const newScreenshots = this.newScreenshots || [];
    
    // Удаляем секцию загрузки скриншотов
    const uploadSection = document.querySelector('.screenshot-upload-section');
    if (uploadSection) {
      uploadSection.remove();

    }
    
    // Очищаем массив новых скриншотов
    this.newScreenshots = [];
    
    // Сохраняем изменения
    this.saveRecordChanges(record, newTitle, newDescription, newTags, newScreenshots);
  }
  
  async saveRecordChanges(record, newTitle, newDescription, newTags, newScreenshots = []) {
    try {





      
      // Подготавливаем данные обновления
      const updateData = {
        title: newTitle,
        description: newDescription,
        tags: newTags || record.tags
      };
      
      // Если есть новые скриншоты, добавляем их
      if (newScreenshots.length > 0) {


        
        // Конвертируем файлы в массив данных
        const screenshotData = [];
        for (const file of newScreenshots) {
          try {
            // Сжимаем изображение если нужно
            const settings = await this.storageService.getSettings();
            let processedFile = file;
            
            if (file.type.startsWith('image/')) {
              try {
                const compressedDataUrl = await this.storageService.compressImage(file, settings.imageQuality);
                const response = await fetch(compressedDataUrl);
                const arrayBuffer = await response.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);
                processedFile = new File([uint8Array], file.name, { type: file.type });
      } catch (error) {

              }
            }
            
            const buf = await processedFile.arrayBuffer();
            const uint8Array = new Uint8Array(buf);
            const dataArray = Array.from(uint8Array);
            screenshotData.push({ name: processedFile.name, data: dataArray });
          } catch (error) {

          }
        }
        
        updateData.newScreenshots = screenshotData;
      }
      
      // Обновляем запись через SessionService
      await this.sessionService.updateRecord(record.id, updateData);
      
      // Обновляем локальные данные без перезагрузки из файловой системы
      this.currentSession = this.sessionService.getSession(this.currentSession.id);
      this.records = this.currentSession.records || [];
      
      // Обновляем содержимое модального окна
      const recordIndex = this.records.findIndex(r => r.id === record.id);
      if (recordIndex !== -1) {
        const updatedRecord = this.records[recordIndex];
        const modalContent = document.querySelector('.modal-content .record-detail');
        
        if (modalContent) {
          const newContent = this.createRecordDetailContent(updatedRecord);
          modalContent.outerHTML = newContent;
          await this.setupScreenshotClickHandlers(updatedRecord);
        }
        
        // Обновляем футер с кнопками
        const modalFooter = document.querySelector('.modal-footer');
        if (modalFooter) {
          modalFooter.innerHTML = '';
          
          // Кнопка "Копировать"
          const copyButton = createElement('button', {
            className: 'btn btn-secondary',
            textContent: this.languageService.translate('btn_copy_to_clipboard')
          });
          copyButton.addEventListener('click', () => this.copyRecordToClipboard(updatedRecord));
          
          // Кнопка "Редактировать"
          const editButton = createElement('button', {
            className: 'btn btn-secondary',
            textContent: this.languageService.translate('btn_edit')
          });
          editButton.addEventListener('click', () => this.toggleEditMode());
          
          modalFooter.appendChild(copyButton);
          modalFooter.appendChild(editButton);
        }
      }
      
      // Обновляем список записей
      this.renderRecords();
      
      // Очищаем массив новых скриншотов
      this.newScreenshots = [];
      
      this.toastService.success(this.languageService.translate('msg_record_updated'));

      } catch (error) {

      this.toastService.error(`${this.languageService.translate('msg_error_update')}: ${error.message}`);
    }
  }
  
  async editRecord(index) {
    const record = this.records[index];
    if (!record) return;
    
    // Показываем модальное окно в режиме редактирования
    this.currentRecordIndex = index;
    this.isEditMode = true; // Входим в режим редактирования
    
    const modal = new Modal({
      title: `${this.getTypeIcon(record.type)} ${record.type.toUpperCase()}`,
      content: this.createRecordDetailContent(record, true),
      size: 'large',
      actions: [
        {
          text: this.languageService.translate('btn_copy_to_clipboard'),
          className: 'btn btn-secondary',
          onClick: () => this.copyRecordToClipboard(record)
        },
        {
          text: this.languageService.translate('btn_save'),
          className: 'btn btn-primary',
          onClick: () => this.toggleEditMode()
        }
      ],
      onClose: () => this.hideRecordDetail()
    });
    
    modal.render();
    modal.show();
    
    // Add click handlers for screenshots
    await this.setupScreenshotClickHandlers(record);
    
    // Входим в режим редактирования
    await this.enterEditMode(record);
  }
  
  async loadRecords() {
    if (this.currentSession) {
      try {
        // Перезагружаем сессии из файловой системы
        await this.sessionService.loadSessions();
        
        // Получаем обновленную сессию
        const updatedSession = this.sessionService.getSession(this.currentSession.id);
      
      if (updatedSession) {
        this.currentSession = updatedSession;
        this.records = this.currentSession.records || [];

        } else {

        }
      } catch (error) {

      }
    }
  }

  async deleteRecord(index) {
    const record = this.records[index];
    if (!record) {

      this.toastService.error(this.languageService.translate('msg_record_not_found'));
      return;
    }
    
    if (!confirm(`${this.languageService.translate('confirm_delete_record')} "${record.title}"?`)) return;
    
    try {



      
      // Проверяем, что запись существует в текущей сессии
      const sessionRecord = this.currentSession.records.find(r => r.id === record.id);
      if (!sessionRecord) {

        this.toastService.error(this.languageService.translate('msg_record_not_in_session'));
        return;
      }
      
      await this.sessionService.deleteRecord(record.id);
      
      // Обновляем локальные данные без перезагрузки из файловой системы
      this.allRecords = this.currentSession.records || [];
      this.records = [...this.allRecords];
      
      // Применяем текущие фильтры
      this.applyFilters();
      
      // Обновляем пагинацию и пересчитываем страницы
      this.updatePagination();
      
      // Если текущая страница стала пустой, переходим на предыдущую
      if (this.pagination.currentPage > this.pagination.totalPages && this.pagination.totalPages > 0) {
        this.pagination.currentPage = this.pagination.totalPages;
      }
      
      // Перерисовываем записи с учетом новой пагинации
      this.renderRecords();
      

      this.toastService.success(this.languageService.translate('msg_record_deleted'));
    } catch (error) {

      this.toastService.error(this.languageService.translate('msg_error_delete'));
    }
  }
  
  async deleteScreenshot(record, screenshotIndex) {
    // Убираем confirm диалог - удаляем сразу
    
    try {
      // Сохраняем состояние режима редактирования
      const wasInEditMode = this.isEditMode;

      
      // Получаем путь к скриншоту
      const screenshotItem = record.screenshots[screenshotIndex];
      let screenshotPath;
      
      if (typeof screenshotItem === 'string') {
        screenshotPath = screenshotItem;
      } else if (screenshotItem && typeof screenshotItem === 'object') {
        screenshotPath = screenshotItem.path || screenshotItem.name || String(screenshotItem);
      } else {
        screenshotPath = String(screenshotItem);
      }
      

      
      // Удаляем файл из файловой системы
      if (this.storageService.directoryHandle && screenshotPath) {
        try {
          const parts = screenshotPath.split('/');
          const filename = parts.pop();
          const subdirs = parts;
          

          
          // Navigate to session directory
          let currentDir;
          try {
            currentDir = await this.storageService.directoryHandle.getDirectoryHandle(this.currentSession.id);
          } catch (dirError) {

            throw new Error(`Session directory not found: ${this.currentSession.id}`);
          }
          
          // Navigate through subdirectories
          for (const subdir of subdirs) {
            if (subdir) {
              try {
                currentDir = await currentDir.getDirectoryHandle(subdir);
              } catch (subdirError) {

                throw new Error(`Subdirectory not found: ${subdir}`);
              }
            }
          }
          
          // Delete the file
          try {
            await currentDir.removeEntry(filename);

          } catch (removeError) {

            throw new Error(`Failed to remove file: ${filename}`);
          }
        } catch (fsError) {

          console.error('File deletion error details:', {
            name: fsError.name,
            message: fsError.message,
            code: fsError.code,
            stack: fsError.stack
          });
          this.toastService.error(this.languageService.translate('error_file_delete').replace('{msg}', fsError.message || fsError.name));
        }
      }
      
      // Удаляем из массива screenshots в записи
      record.screenshots.splice(screenshotIndex, 1);
      
      // Обновляем запись в сессии
      await this.sessionService.updateRecord(record.id, {
        screenshots: record.screenshots
      });
      


      
      // Обновляем локальные данные без перезагрузки из файловой системы
      this.currentSession = this.sessionService.getSession(this.currentSession.id);
      this.records = this.currentSession.records || [];
      
      // Обновляем содержимое текущего модального окна
      const recordIndex = this.records.findIndex(r => r.id === record.id);
      if (recordIndex !== -1) {
        const updatedRecord = this.records[recordIndex];
        const modalContent = document.querySelector('.modal-content .record-detail');
        
        if (modalContent) {
          // Если мы были в режиме редактирования, обновляем с isEditMode = true
          const newContent = this.createRecordDetailContent(updatedRecord, wasInEditMode);
          modalContent.outerHTML = newContent;
          
          // Переподключаем обработчики событий для скриншотов
          await this.setupScreenshotClickHandlers(updatedRecord);
          
          // Если были в режиме редактирования, восстанавливаем его
          if (wasInEditMode) {
            // Восстанавливаем режим редактирования
            await this.enterEditMode(updatedRecord);
          }
          
          // Если все скриншоты удалены, скрываем секцию
          if (!updatedRecord.screenshots || updatedRecord.screenshots.length === 0) {
            this.hideScreenshotsSection();
          }
        }
      }
      
      this.toastService.success(this.languageService.translate('msg_screenshot_deleted'));
    } catch (error) {

      this.toastService.error(`${this.languageService.translate('msg_error_delete')}: ${error.message}`);
    }
  }
  
  confirmDeleteSession() {
    if (!this.currentSession) {
      this.toastService.warning(this.languageService.translate('msg_no_session_selected'));
      return;
    }
    
    const modal = new Modal({
      title: this.languageService.translate('confirm_delete_session_title'),
      content: `
        <div style="padding: 20px 0;">
          <p style="margin: 0 0 16px 0; font-size: 16px;">
            ${this.languageService.translate('confirm_delete_session_message')} <strong>"${this.currentSession.title || this.currentSession.id}"</strong>?
          </p>
          <p style="margin: 0 0 16px 0; color: var(--danger); font-weight: 500;">
            ${this.languageService.translate('confirm_delete_session_warning')}
          </p>
          <p style="margin: 0; font-size: 14px; color: var(--muted);">
            ${this.languageService.translate('confirm_delete_session_details')}
            <ul style="margin: 8px 0 0 20px;">
              <li>${this.languageService.translate('confirm_delete_session_records')} (${this.currentSession.records?.length || 0} шт.)</li>
              <li>${this.languageService.translate('confirm_delete_session_images')}</li>
              <li>${this.languageService.translate('confirm_delete_session_json')}</li>
              <li>${this.languageService.translate('confirm_delete_session_folder')}</li>
            </ul>
          </p>
        </div>
        <div style="display: flex; gap: 12px; justify-content: flex-end; margin-top: 20px;">
          <button id="btnCancelDelete" class="btn">${this.languageService.translate('confirm_delete_session_cancel')}</button>
          <button id="btnConfirmDelete" class="btn btn-danger">${this.languageService.translate('confirm_delete_session_confirm')}</button>
        </div>
      `,
      size: 'medium',
      showCloseButton: true
    });
    
    modal.render();
    modal.show();
    
    // Add button handlers
    const btnCancel = document.getElementById('btnCancelDelete');
    const btnConfirm = document.getElementById('btnConfirmDelete');
    
    if (btnCancel) {
      btnCancel.addEventListener('click', () => modal.close());
    }
    
    if (btnConfirm) {
      btnConfirm.addEventListener('click', async () => {
        modal.close();
        await this.deleteSession();
      });
    }
  }
  
  async deleteSession() {
    if (!this.currentSession) return;
    
    try {
      const sessionId = this.currentSession.id;
      const sessionTitle = this.currentSession.title || sessionId;
      
      this.toastService.info(this.languageService.translate('msg_deleting_session'));
      
      // Удаляем сессию через SessionService
      await this.sessionService.deleteSession(sessionId);
      
      // Перезагружаем список сессий
      await this.loadSessions();
      
      this.toastService.success(`${this.languageService.translate('msg_session_deleted')}: "${sessionTitle}"`);
    } catch (error) {

      this.toastService.error(`${this.languageService.translate('msg_error_delete')}: ${error.message}`);
    }
  }
  
  // Фильтры
  
  buildFilters() {
    if (!this.allRecords || this.allRecords.length === 0) {
      this.elements.filtersSection.style.display = 'none';
      return;
    }
    
    this.elements.filtersSection.style.display = 'block';
    
    // Собираем уникальные типы
    const types = [...new Set(this.allRecords.map(r => r.type))];
    this.renderTypeFilters(types);
    
    // Собираем уникальные теги
    const allTags = this.allRecords.flatMap(r => r.tags || []);
    const uniqueTags = [...new Set(allTags)];
    this.renderTagFilters(uniqueTags);
    
    this.updateFilterCount();
  }
  
  renderTypeFilters(types) {
    this.elements.typeFilters.innerHTML = '';
    
    const typeLabels = {
      bug: '🐞 Bug',
      note: '📝 Note',
      idea: '💡 Idea',
      question: '❓ Question'
    };
    
    types.forEach(type => {
      const chip = createElement('div', {
        className: 'filter-chip',
        textContent: typeLabels[type] || type,
        'data-type': type
      });
      
      chip.addEventListener('click', () => this.toggleTypeFilter(type, chip));
      this.elements.typeFilters.appendChild(chip);
    });
  }
  
  renderTagFilters(tags) {
    this.elements.tagFilters.innerHTML = '';
    
    if (tags.length === 0) {
      const noTagsText = this.languageService.translate('filter_no_tags');
      this.elements.tagFilters.innerHTML = `<span class="muted" style="font-size: 13px;">${noTagsText}</span>`;
      return;
    }
    
    tags.forEach(tag => {
      const chip = createElement('div', {
        className: 'filter-chip',
        textContent: tag,
        'data-tag': tag
      });
      
      chip.addEventListener('click', () => this.toggleTagFilter(tag, chip));
      this.elements.tagFilters.appendChild(chip);
    });
  }
  
  toggleTypeFilter(type, chipElement) {
    const index = this.filters.types.indexOf(type);
    
    if (index === -1) {
      this.filters.types.push(type);
      chipElement.classList.add('active');
    } else {
      this.filters.types.splice(index, 1);
      chipElement.classList.remove('active');
    }
    
    this.applyFilters();
  }
  
  toggleTagFilter(tag, chipElement) {
    const index = this.filters.tags.indexOf(tag);
    
    if (index === -1) {
      this.filters.tags.push(tag);
      chipElement.classList.add('active');
    } else {
      this.filters.tags.splice(index, 1);
      chipElement.classList.remove('active');
    }
    
    this.applyFilters();
  }
  
  applyFilters() {
    let filtered = [...this.allRecords];
    
    // Поиск по заголовку
    if (this.searchQuery) {
      filtered = filtered.filter(record => 
        record.title && record.title.toLowerCase().includes(this.searchQuery)
      );
    }
    
    // Фильтр по типам
    if (this.filters.types.length > 0) {
      filtered = filtered.filter(record => this.filters.types.includes(record.type));
    }
    
    // Фильтр по тегам (запись должна содержать хотя бы один из выбранных тегов)
    if (this.filters.tags.length > 0) {
      filtered = filtered.filter(record => {
        return record.tags && record.tags.some(tag => this.filters.tags.includes(tag));
      });
    }
    
    // Фильтр по дате
    if (this.filters.dateFrom || this.filters.dateTo) {
      console.log('RecentApp: Applying date filter:', {
        dateFrom: this.filters.dateFrom,
        dateTo: this.filters.dateTo,
        recordsBeforeFilter: filtered.length
      });
      
      filtered = filtered.filter(record => {
        const recordDate = new Date(record.timestamp);
        const fromDate = this.filters.dateFrom ? new Date(this.filters.dateFrom) : null;
        const toDate = this.filters.dateTo ? new Date(this.filters.dateTo) : null;
        
        // Устанавливаем время для корректного сравнения дат
        if (fromDate) {
          fromDate.setHours(0, 0, 0, 0);
        }
        if (toDate) {
          toDate.setHours(23, 59, 59, 999);
        }
        
        let matches = true;
        
        if (fromDate && recordDate < fromDate) {
          matches = false;
        }
        
        if (toDate && recordDate > toDate) {
          matches = false;
        }
        
        console.log('RecentApp: Record date filter check:', {
          recordId: record.id,
          recordDate: recordDate.toISOString(),
          recordTimestamp: record.timestamp,
          fromDate: fromDate ? fromDate.toISOString() : null,
          toDate: toDate ? toDate.toISOString() : null,
          matches
        });
        
        return matches;
      });
      
      console.log('RecentApp: Date filter result:', {
        recordsAfterFilter: filtered.length
      });
    }
    
    this.records = filtered;
    this.pagination.currentPage = 1; // Сбрасываем на первую страницу при фильтрации
    this.renderRecords();
    this.updateFilterCount();
  }
  
  resetFilters() {
    this.filters.types = [];
    this.filters.tags = [];
    this.filters.dateFrom = '';
    this.filters.dateTo = '';
    this.searchQuery = '';
    
    // Очищаем поиск
    if (this.elements.searchInput) {
      this.elements.searchInput.value = '';
    }
    
    // Очищаем фильтр даты
    if (this.elements.dateFrom) {
      this.elements.dateFrom.value = '';
    }
    if (this.elements.dateTo) {
      this.elements.dateTo.value = '';
    }
    
    // Убираем active класс со всех чипов
    const allChips = this.elements.filtersSection.querySelectorAll('.filter-chip');
    allChips.forEach(chip => chip.classList.remove('active'));
    
    this.records = [...this.allRecords];
    this.renderRecords();
    this.updateFilterCount();
  }
  
  handleSearch() {
    this.searchQuery = this.elements.searchInput.value.trim().toLowerCase();
    this.applyFilters();
  }
  
  clearSearch() {
    this.searchQuery = '';
    this.elements.searchInput.value = '';
    this.applyFilters();
  }
  
  
  handleDateFilter() {
    this.filters.dateFrom = this.elements.dateFrom.value;
    this.filters.dateTo = this.elements.dateTo.value;
    console.log('RecentApp: Date filter changed:', {
      dateFrom: this.filters.dateFrom,
      dateTo: this.filters.dateTo
    });
    this.applyFilters();
  }
  
  clearDateFilter() {
    this.filters.dateFrom = '';
    this.filters.dateTo = '';
    this.elements.dateFrom.value = '';
    this.elements.dateTo.value = '';

    this.applyFilters();
  }
  
  updateFilterCount() {
    const totalRecords = this.allRecords.length;
    const filteredRecords = this.records.length;
    const activeFilters = this.filters.types.length + this.filters.tags.length;
    const hasSearch = this.searchQuery.length > 0;
    const hasDateFilter = this.filters.dateFrom || this.filters.dateTo;
    
    const shownText = this.languageService.translate('filter_shown');
    const ofText = this.languageService.translate('filter_of');
    const activeText = this.languageService.translate('filter_active');
    
    if (activeFilters === 0 && !hasSearch && !hasDateFilter) {
      this.elements.filterCount.textContent = `${shownText} ${totalRecords} ${ofText} ${totalRecords}`;
      this.elements.filterCount.classList.remove('has-results');
    } else {
      let filterText = '';
      if (activeFilters > 0) filterText += `, ${activeText} ${activeFilters}`;
      if (hasSearch) filterText += `, поиск: "${this.searchQuery}"`;
      if (hasDateFilter) {
        const dateFrom = this.filters.dateFrom ? new Date(this.filters.dateFrom).toLocaleDateString() : '';
        const dateTo = this.filters.dateTo ? new Date(this.filters.dateTo).toLocaleDateString() : '';
        let dateRange = '';
        if (dateFrom && dateTo) {
          dateRange = `${dateFrom} — ${dateTo}`;
        } else if (dateFrom) {
          dateRange = `от ${dateFrom}`;
        } else if (dateTo) {
          dateRange = `до ${dateTo}`;
        }
        filterText += `, дата: ${dateRange}`;
      }
      
      this.elements.filterCount.textContent = `${shownText} ${filteredRecords} ${ofText} ${totalRecords} (${filterText.substring(2)})`;
      this.elements.filterCount.classList.add('has-results');
    }
  }
  
  // Пагинация
  
  updatePagination() {
    this.pagination.totalRecords = this.records.length;
    this.pagination.totalPages = Math.ceil(this.pagination.totalRecords / this.pagination.pageSize);
    
    // Корректируем текущую страницу, если она вышла за пределы
    if (this.pagination.currentPage > this.pagination.totalPages) {
      this.pagination.currentPage = Math.max(1, this.pagination.totalPages);
    }
  }
  
  renderPagination() {
    // Скрываем пагинацию только если записей вообще нет или всего 1 запись
    if (this.pagination.totalRecords <= 1) {
      this.elements.paginationContainer.style.display = 'none';
      return;
    }
    
    this.elements.paginationContainer.style.display = 'flex';
    
    // Обновляем информацию о странице
    const pageText = this.languageService.translate('pagination_page');
    const ofText = this.languageService.translate('filter_of');
    this.elements.pageInfo.textContent = `${pageText} ${this.pagination.currentPage} ${ofText} ${this.pagination.totalPages}`;
    
    // Обновляем информацию о записях
    const startRecord = (this.pagination.currentPage - 1) * this.pagination.pageSize + 1;
    const endRecord = Math.min(this.pagination.currentPage * this.pagination.pageSize, this.pagination.totalRecords);
    const shownText = this.languageService.translate('pagination_shown');
    this.elements.recordsInfo.textContent = `${shownText} ${startRecord}-${endRecord} ${ofText} ${this.pagination.totalRecords}`;
    
    // Обновляем состояние кнопок
    this.elements.btnFirstPage.disabled = this.pagination.currentPage === 1;
    this.elements.btnPrevPage.disabled = this.pagination.currentPage === 1;
    this.elements.btnNextPage.disabled = this.pagination.currentPage === this.pagination.totalPages;
    this.elements.btnLastPage.disabled = this.pagination.currentPage === this.pagination.totalPages;
  }
  
  handlePageSizeChange() {
    this.pagination.pageSize = parseInt(this.elements.pageSize.value);
    this.pagination.currentPage = 1; // Сбрасываем на первую страницу
    this.renderRecords();
  }
  
  goToPage(page) {
    if (page < 1 || page > this.pagination.totalPages) return;
    
    this.pagination.currentPage = page;
    this.renderRecords();
    
    // Прокручиваем к началу списка
    this.elements.list.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  
  updateLanguage() {
    // Update title
    document.querySelector('h1').textContent = this.languageService.translate('recent_title');
    
    // Update labels
    const labels = document.querySelectorAll('label');
    labels.forEach(label => {
      if (label.textContent.includes('Выберите сессию') || label.textContent.includes('Select session')) {
        label.textContent = this.languageService.translate('select_session');
      }
    });
    
    // Update buttons
    if (this.elements.btnExport) {
      this.elements.btnExport.textContent = this.languageService.translate('btn_export');
    }
    
    if (this.elements.btnDeleteSession) {
      const translatedText = this.languageService.translate('btn_delete_session');
      this.elements.btnDeleteSession.textContent = translatedText;

    }
    
    // Update search elements
    if (this.elements.searchInput) {
      this.elements.searchInput.placeholder = this.languageService.translate('search_placeholder');
    }
    
    const searchLabel = document.querySelector('.search-label');
    if (searchLabel) {
      searchLabel.textContent = this.languageService.translate('search_label') + ':';
    }
    
    // Update filter labels
    const filterLabels = document.querySelectorAll('.filter-label');
    if (filterLabels[0]) {
      filterLabels[0].textContent = this.languageService.translate('filter_type_short') + ':';
    }
    if (filterLabels[1]) {
      filterLabels[1].textContent = this.languageService.translate('filter_tags_short') + ':';
    }
    
    if (this.elements.btnResetFilters) {
      this.elements.btnResetFilters.textContent = this.languageService.translate('btn_reset_short');
    }
    
    // Update pagination labels
    const paginationLabel = document.querySelector('.pagination-label');
    if (paginationLabel) {
      paginationLabel.textContent = this.languageService.translate('pagination_records_per_page');
    }
    
    // Update pagination button titles
    if (this.elements.btnFirstPage) {
      this.elements.btnFirstPage.title = this.languageService.translate('pagination_first_page');
    }
    if (this.elements.btnPrevPage) {
      this.elements.btnPrevPage.title = this.languageService.translate('pagination_prev_page');
    }
    if (this.elements.btnNextPage) {
      this.elements.btnNextPage.title = this.languageService.translate('pagination_next_page');
    }
    if (this.elements.btnLastPage) {
      this.elements.btnLastPage.title = this.languageService.translate('pagination_last_page');
    }
    
    // Update elements with data-i18n attributes
    const elementsWithI18n = document.querySelectorAll('[data-i18n]');
    elementsWithI18n.forEach(element => {
      const key = element.getAttribute('data-i18n');
      if (key) {
        element.textContent = this.languageService.translate(key);

      }
    });
    
    // Update elements with data-i18n-placeholder attributes
    const elementsWithI18nPlaceholder = document.querySelectorAll('[data-i18n-placeholder]');
    elementsWithI18nPlaceholder.forEach(element => {
      const key = element.getAttribute('data-i18n-placeholder');
      if (key) {
        element.placeholder = this.languageService.translate(key);

      }
    });
    
    // Update elements with data-i18n-title attributes
    const elementsWithI18nTitle = document.querySelectorAll('[data-i18n-title]');
    elementsWithI18nTitle.forEach(element => {
      const key = element.getAttribute('data-i18n-title');
      if (key) {
        element.title = this.languageService.translate(key);

      }
    });

    // Re-render current session data if available
    if (this.currentSession) {
      this.renderSessionInfo();
      this.buildFilters();
      this.renderRecords();
    }
  }
  
  destroy() {
    this.cleanup.forEach(cleanup => cleanup());
    this.languageService.removeListener(() => this.updateLanguage());
  }
}

// Initialize app
const app = new RecentApp();
app.init();
