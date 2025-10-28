/**
 * Report Application
 */

import { $, $$, createElement, addEventListener } from '../../utils/dom.js';
import { SessionService } from '../../services/SessionService.js';
import { ThemeService } from '../../services/ThemeService.js';
import { LanguageService } from '../../services/LanguageService.js';
import { StorageService } from '../../services/StorageService.js';

export class ReportApp {
  constructor() {
    this.storageService = new StorageService();
    this.sessionService = new SessionService(this.storageService);
    this.themeService = new ThemeService();
    this.languageService = new LanguageService();
    this.elements = {};
    this.cleanup = [];
    this.currentSession = null;
    this.allRecords = []; // Все записи без пагинации
    this.filteredRecords = []; // Отфильтрованные записи
    this.dateFilter = {
      dateFrom: '',
      dateTo: ''
    };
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
  }
  
  showNoFolderMessage() {
    const container = document.querySelector('.report-container');
    if (container) {
      const alert = document.createElement('div');
      alert.className = 'alert alert-warning';
      alert.innerHTML = `
        <p><strong>Рабочая папка не выбрана</strong></p>
        <p>Перейдите в <a href="${chrome.runtime.getURL('src/pages/options.html')}" target="_blank">настройки</a> и выберите папку для хранения сессий.</p>
      `;
      container.appendChild(alert);
    }
  }
  
  async requestFolderAccess() {
    const container = document.querySelector('.report-container');
    if (container) {
      const alert = document.createElement('div');
      alert.className = 'alert alert-info';
      alert.innerHTML = `
        <p><strong>Требуется доступ к папке</strong></p>
        <p>Рабочая папка была выбрана ранее, но требуется подтвердить доступ.</p>
        <button id="btnGrantAccess" class="btn btn-primary">Подтвердить доступ</button>
      `;
      container.appendChild(alert);
      
      const btnGrantAccess = document.getElementById('btnGrantAccess');
      if (btnGrantAccess) {
        btnGrantAccess.addEventListener('click', async () => {
          try {
            btnGrantAccess.textContent = 'Подключение...';
            btnGrantAccess.disabled = true;
            
            await this.storageService.selectWorkFolder();
            
            // Обновляем sessionService с новым handle
            await this.sessionService.init();
            
            // Удаляем alert и загружаем сессии
            alert.remove();
            await this.loadSessions();
            
            this.setMessage('Доступ к папке подтвержден');
          } catch (error) {
            console.error('Error granting access:', error);
            alert.className = 'alert alert-danger';
            alert.innerHTML = `
              <p><strong>Ошибка доступа</strong></p>
              <p>${error.message}</p>
              <p>Попробуйте выбрать папку заново в <a href="${chrome.runtime.getURL('src/pages/options.html')}" target="_blank">настройках</a>.</p>
            `;
          }
        });
      }
    }
  }
  
  setMessage(text) {
    const msgElement = document.querySelector('#msg, .message');
    if (msgElement) {
      msgElement.textContent = text || '';
      msgElement.style.display = text ? 'block' : 'none';
      if (text) {
        setTimeout(() => {
          msgElement.textContent = '';
          msgElement.style.display = 'none';
        }, 3000);
      }
    }
  }
  
  setupElements() {
    this.elements = {
      sessionSelect: $('#sessionSelect'),
      sessionInfo: $('#sessionInfo'),
      dateFrom: $('#dateFrom'),
      dateTo: $('#dateTo'),
      btnClearDate: $('#btnClearDate'),
      typeChart: $('#typeChart'),
      tagChart: $('#tagChart'),
      recordsTable: $('#recordsTable'),
      paginationContainer: $('#paginationContainer'),
      pageSize: $('#pageSize'),
      btnFirstPage: $('#btnFirstPage'),
      btnPrevPage: $('#btnPrevPage'),
      btnNextPage: $('#btnNextPage'),
      btnLastPage: $('#btnLastPage'),
      pageInfo: $('#pageInfo'),
      recordsInfo: $('#recordsInfo')
    };
  }
  
  setupEventListeners() {
    this.elements.sessionSelect.addEventListener('change', () => this.loadSession());
    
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
      await this.renderSessionSelect(sessions);
    } catch (error) {
      console.error('Error loading sessions:', error);
    }
  }
  
  async renderSessionSelect(sessions) {
    this.elements.sessionSelect.innerHTML = '';
    
    sessions.forEach(session => {
      const option = createElement('option', {
        value: session.id,
        textContent: session.title || session.id
      });
      this.elements.sessionSelect.appendChild(option);
    });
    
    if (sessions.length > 0) {
      let preferredId = null;
      // Приоритет 1: сохранённая активная сессия в chrome.storage.local
      try {
        const stored = await chrome.storage.local.get('currentSessionId');
        if (stored.currentSessionId) {
          const found = sessions.find(s => s.id === stored.currentSessionId);
          if (found) preferredId = stored.currentSessionId;
      }
      } catch (e) {}
      // Приоритет 2: активная в SessionService
      if (!preferredId && this.sessionService.currentSession && this.sessionService.currentSession.id) {
        const found = sessions.find(s => s.id === this.sessionService.currentSession.id);
        if (found) preferredId = this.sessionService.currentSession.id;
      }
      // Приоритет 3: первая
      if (!preferredId) preferredId = sessions[0].id;
      this.elements.sessionSelect.value = preferredId;
      await this.loadSession();
    }
  }
  
  async loadSession() {
    const sessionId = this.elements.sessionSelect.value;
    if (!sessionId) return;
    
    try {
      this.currentSession = this.sessionService.getSession(sessionId);
      if (this.currentSession) {
        this.allRecords = this.currentSession.records || [];
        this.applyDateFilter();
        this.renderSessionInfo();
        this.renderCharts();
        this.renderRecordsTable();
      }
    } catch (error) {
      console.error('Error loading session:', error);
    }
  }
  
  handleDateFilter() {
    this.dateFilter.dateFrom = this.elements.dateFrom.value;
    this.dateFilter.dateTo = this.elements.dateTo.value;
    console.log('ReportApp: Date filter changed:', this.dateFilter);
    this.applyDateFilter();
  }
  
  clearDateFilter() {
    this.dateFilter.dateFrom = '';
    this.dateFilter.dateTo = '';
    this.elements.dateFrom.value = '';
    this.elements.dateTo.value = '';
    console.log('ReportApp: Date filter cleared');
    this.applyDateFilter();
  }
  
  applyDateFilter() {
    if (!this.currentSession || !this.allRecords) {
      this.filteredRecords = [];
      return;
    }
    
    let filtered = [...this.allRecords];
    
    // Фильтр по дате
    if (this.dateFilter.dateFrom || this.dateFilter.dateTo) {
      filtered = filtered.filter(record => {
        const recordDate = new Date(record.timestamp);
        const fromDate = this.dateFilter.dateFrom ? new Date(this.dateFilter.dateFrom) : null;
        const toDate = this.dateFilter.dateTo ? new Date(this.dateFilter.dateTo) : null;
        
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
        
        return matches;
      });
    }
    
    this.filteredRecords = filtered;
    console.log('ReportApp: Date filter applied:', {
      totalRecords: this.allRecords.length,
      filteredRecords: this.filteredRecords.length
    });
    
    // Обновляем отображение
    this.renderSessionInfo();
    this.renderCharts();
    this.renderRecordsTable();
  }
  
  renderSessionInfo() {
    if (!this.currentSession) return;
    
    const totalRecords = this.allRecords.length;
    const filteredRecords = this.filteredRecords.length;
    const hasDateFilter = this.dateFilter.dateFrom || this.dateFilter.dateTo;
    
    this.elements.sessionInfo.innerHTML = `
      <h3>${this.currentSession.title || 'Untitled Session'}</h3>
      <p>${this.currentSession.description || this.languageService.translate('no_description')}</p>
      <div class="session-stats">
        <div class="stat">
          <span class="stat-label">${this.languageService.translate('total_records')}</span>
          <span class="stat-value">${totalRecords}</span>
        </div>
        ${hasDateFilter ? `
        <div class="stat">
          <span class="stat-label">Отфильтровано записей</span>
          <span class="stat-value">${filteredRecords}</span>
        </div>
        ` : ''}
        <div class="stat">
          <span class="stat-label">${this.languageService.translate('period')}</span>
          <span class="stat-value">
            ${this.currentSession.createdAt ? new Date(this.currentSession.createdAt).toLocaleDateString() : 'N/A'} - 
            ${this.currentSession.updatedAt ? new Date(this.currentSession.updatedAt).toLocaleDateString() : 'N/A'}
          </span>
        </div>
      </div>
    `;
  }
  
  
  renderCharts() {
    if (!this.currentSession) return;
    
    // Используем отфильтрованные записи для статистики
    const stats = this.calculateStats(this.filteredRecords);
    
    // Type chart
    this.renderTypeChart(stats.byType);
    
    // Tag chart
    this.renderTagChart(stats.byTag);
  }
  
  calculateStats(records) {
    const byType = {};
    const byTag = {};
    
    records.forEach(record => {
      // Статистика по типам
      byType[record.type] = (byType[record.type] || 0) + 1;
      
      // Статистика по тегам
      if (record.tags) {
        record.tags.forEach(tag => {
          byTag[tag] = (byTag[tag] || 0) + 1;
        });
      }
    });
    
    return { byType, byTag };
  }
  
  renderTypeChart(typeStats) {
    const total = Object.values(typeStats).reduce((sum, count) => sum + count, 0);
    if (total === 0) {
      this.elements.typeChart.innerHTML = `<p class="muted">${this.languageService.translate('msg_no_data')}</p>`;
      return;
    }
    
    const typeLabels = {
      bug: `🐞 ${this.languageService.translate('bugs')}`,
      note: `📝 ${this.languageService.translate('notes')}`,
      idea: `💡 ${this.languageService.translate('ideas')}`,
      question: `❓ ${this.languageService.translate('questions')}`
    };
    
    const chartHtml = Object.entries(typeStats)
      .map(([type, count]) => {
        const percentage = ((count / total) * 100).toFixed(1);
        return `
          <div class="chart-item">
            <div class="chart-label">${typeLabels[type] || type}</div>
            <div class="chart-bar">
              <div class="chart-fill" style="width: ${percentage}%"></div>
            </div>
            <div class="chart-value">${count} (${percentage}%)</div>
          </div>
        `;
      })
      .join('');
    
    this.elements.typeChart.innerHTML = `
      <div class="chart">
        <h4>${this.languageService.translate('distribution_by_types')}</h4>
        <div class="chart-content">${chartHtml}</div>
      </div>
    `;
  }
  
  renderTagChart(tagStats) {
    const total = Object.values(tagStats).reduce((sum, count) => sum + count, 0);
    if (total === 0) {
      this.elements.tagChart.innerHTML = `<p class="muted">${this.languageService.translate('msg_no_data')}</p>`;
      return;
    }
    
    const sortedTags = Object.entries(tagStats)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10); // Top 10 tags
    
    const chartHtml = sortedTags
      .map(([tag, count]) => {
        const percentage = ((count / total) * 100).toFixed(1);
        return `
          <div class="chart-item">
            <div class="chart-label">${tag}</div>
            <div class="chart-bar">
              <div class="chart-fill" style="width: ${percentage}%"></div>
            </div>
            <div class="chart-value">${count} (${percentage}%)</div>
          </div>
        `;
      })
      .join('');
    
    this.elements.tagChart.innerHTML = `
      <div class="chart">
        <h4>${this.languageService.translate('popular_tags')}</h4>
        <div class="chart-content">${chartHtml}</div>
      </div>
    `;
  }
  
  renderRecordsTable() {
    if (!this.currentSession) return;
    
    if (this.filteredRecords.length === 0) {
      this.elements.recordsTable.innerHTML = `<p class="muted">${this.languageService.translate('msg_no_records')}</p>`;
      this.elements.paginationContainer.style.display = 'none';
      return;
    }
    
    // Вычисляем пагинацию на основе отфильтрованных записей
    this.updatePagination();
    
    // Получаем записи для текущей страницы
    const startIndex = (this.pagination.currentPage - 1) * this.pagination.pageSize;
    const endIndex = startIndex + this.pagination.pageSize;
    const pageRecords = this.filteredRecords.slice(startIndex, endIndex);
    
    const tableHtml = `
      <table class="records-table">
        <thead>
          <tr>
            <th>${this.languageService.translate('type')}</th>
            <th>${this.languageService.translate('title')}</th>
            <th>${this.languageService.translate('description')}</th>
            <th>${this.languageService.translate('tags')}</th>
            <th>${this.languageService.translate('date')}</th>
          </tr>
        </thead>
        <tbody>
          ${pageRecords.map((record, pageIndex) => {
            const actualIndex = startIndex + pageIndex;
            return `
            <tr class="clickable-row" data-record-id="${record.id}" data-record-index="${actualIndex}" style="cursor: pointer;">
              <td class="record-type">
                <span class="type-badge type-${record.type}">
                  ${this.getTypeIcon(record.type)} ${record.type.toUpperCase()}
                </span>
              </td>
              <td class="record-title">${record.title}</td>
              <td class="record-description">${record.description || ''}</td>
              <td class="record-tags">
                ${record.tags.map(tag => `<span class="chip">${tag}</span>`).join('')}
              </td>
              <td class="record-date">${new Date(record.timestamp).toLocaleString()}</td>
            </tr>
          `}).join('')}
        </tbody>
      </table>
    `;
    
    this.elements.recordsTable.innerHTML = tableHtml;
    
    // Добавляем обработчики кликов на строки
    this.attachRowClickHandlers();
    
    // Показываем пагинацию
    this.renderPagination();
  }
  
  attachRowClickHandlers() {
    const rows = this.elements.recordsTable.querySelectorAll('.clickable-row');
    rows.forEach(row => {
      row.addEventListener('click', () => {
        const recordIndex = parseInt(row.getAttribute('data-record-index'), 10);
        this.openRecordInNewTab(recordIndex);
      });
      
      // Добавляем hover эффект
      row.addEventListener('mouseenter', () => {
        row.style.backgroundColor = 'var(--hover, rgba(0, 0, 0, 0.05))';
      });
      
      row.addEventListener('mouseleave', () => {
        row.style.backgroundColor = '';
      });
    });
  }
  
  async openRecordInNewTab(recordIndex) {
    try {
      // Открываем страницу "Записи сессии"
      const recentUrl = chrome.runtime.getURL('src/pages/recent.html');
      const tab = await chrome.tabs.create({ url: recentUrl });
      
      // Отправляем сообщение для открытия конкретной записи
      // Даем время странице загрузиться
      setTimeout(async () => {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'open-record',
            sessionId: this.currentSession.id,
            recordIndex: recordIndex
          });
        } catch (error) {
          console.error('Error sending message to open record:', error);
        }
      }, 1000);
    } catch (error) {
      console.error('Error opening record in new tab:', error);
    }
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
  
  
  // Пагинация
  
  updatePagination() {
    this.pagination.totalRecords = this.filteredRecords.length;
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
    this.renderRecordsTable();
  }
  
  goToPage(page) {
    if (page < 1 || page > this.pagination.totalPages) return;
    
    this.pagination.currentPage = page;
    this.renderRecordsTable();
    
    // Прокручиваем к началу таблицы
    this.elements.recordsTable.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  
  updateLanguage() {
    // Update title
    const titleElement = document.querySelector('h1');
    if (titleElement) {
      titleElement.textContent = this.languageService.translate('report_title');
    }
    
    // Update labels
    const labels = document.querySelectorAll('label');
    labels.forEach(label => {
      if (label.textContent.includes('Выберите сессию') || label.textContent.includes('Select session')) {
        label.textContent = this.languageService.translate('select_session');
      }
    });
    
    // Update button if exists
    if (this.elements.btnExport) {
      this.elements.btnExport.textContent = this.languageService.translate('btn_export');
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
    
    // Re-render current session data if available
    if (this.currentSession) {
      this.renderSessionInfo();
      this.renderCharts();
      this.renderRecordsTable();
    }
  }
  
  destroy() {
    this.cleanup.forEach(cleanup => cleanup());
    this.languageService.removeListener(() => this.updateLanguage());
  }
}

// Initialize app
const app = new ReportApp();
app.init();
