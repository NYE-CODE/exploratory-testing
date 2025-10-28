/**
 * Toast notification service
 */

export class ToastService {
  constructor() {
    this.container = null;
    this.toasts = [];
    this.init();
  }

  init() {
    // Создаем контейнер для toast-уведомлений
    this.container = document.createElement('div');
    this.container.className = 'toast-container';
    document.body.appendChild(this.container);
  }

  /**
   * Показать toast-уведомление
   * @param {string} message - Текст сообщения
   * @param {string} type - Тип уведомления ('success', 'error', 'info', 'warning')
   * @param {number} duration - Длительность показа в миллисекундах
   */
  show(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Иконка в зависимости от типа
    const icon = this.getIcon(type);
    
    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-message">${message}</div>
      <button class="toast-close" aria-label="Close">×</button>
    `;

    // Добавляем toast в контейнер
    this.container.appendChild(toast);
    this.toasts.push(toast);

    // Анимация появления
    requestAnimationFrame(() => {
      toast.classList.add('toast-show');
    });

    // Обработчик закрытия
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
      this.hide(toast);
    });

    // Автоматическое скрытие
    if (duration > 0) {
      setTimeout(() => {
        this.hide(toast);
      }, duration);
    }

    return toast;
  }

  /**
   * Скрыть toast-уведомление
   * @param {HTMLElement} toast - Элемент toast
   */
  hide(toast) {
    if (!toast || !toast.classList.contains('toast-show')) return;

    toast.classList.remove('toast-show');
    toast.classList.add('toast-hide');

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
      const index = this.toasts.indexOf(toast);
      if (index > -1) {
        this.toasts.splice(index, 1);
      }
    }, 300);
  }

  /**
   * Получить иконку для типа уведомления
   * @param {string} type - Тип уведомления
   * @returns {string} Иконка
   */
  getIcon(type) {
    const icons = {
      success: '✓',
      error: '✕',
      warning: '⚠',
      info: 'ℹ'
    };
    return icons[type] || icons.info;
  }

  /**
   * Показать success toast
   * @param {string} message - Текст сообщения
   * @param {number} duration - Длительность
   */
  success(message, duration = 3000) {
    return this.show(message, 'success', duration);
  }

  /**
   * Показать error toast
   * @param {string} message - Текст сообщения
   * @param {number} duration - Длительность
   */
  error(message, duration = 4000) {
    return this.show(message, 'error', duration);
  }

  /**
   * Показать warning toast
   * @param {string} message - Текст сообщения
   * @param {number} duration - Длительность
   */
  warning(message, duration = 3500) {
    return this.show(message, 'warning', duration);
  }

  /**
   * Показать info toast
   * @param {string} message - Текст сообщения
   * @param {number} duration - Длительность
   */
  info(message, duration = 3000) {
    return this.show(message, 'info', duration);
  }

  /**
   * Очистить все toast-уведомления
   */
  clear() {
    this.toasts.forEach(toast => this.hide(toast));
  }

  /**
   * Уничтожить сервис
   */
  destroy() {
    this.clear();
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.toasts = [];
  }
}

