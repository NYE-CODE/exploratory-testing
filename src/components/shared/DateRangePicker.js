/**
 * Date Range Picker Component
 * Позволяет выбрать период дат в одном интерфейсе
 */

import { $, createElement, addEventListener } from '../../utils/dom.js';

export class DateRangePicker {
  constructor(options = {}) {
    this.container = options.container;
    this.onChange = options.onChange || (() => {});
    this.placeholder = options.placeholder || 'Выберите период';
    this.isOpen = false;
    this.selectedStart = null;
    this.selectedEnd = null;
    this.currentMonth = new Date();
    this.currentYear = new Date().getFullYear();
    this.currentMonthIndex = new Date().getMonth();
    
    this.init();
  }
  
  init() {
    try {
      this.render();
      this.setupEventListeners();
      console.log('DateRangePicker: Initialized successfully');
    } catch (error) {
      console.error('DateRangePicker: Error during initialization:', error);
      throw error;
    }
  }
  
  render() {
    if (!this.container) {
      console.error('DateRangePicker: Container not provided');
      return;
    }
    
    console.log('DateRangePicker: Rendering to container:', this.container);
    
    this.container.innerHTML = '';
    
    // Основное поле ввода
    this.input = createElement('div', {
      className: 'date-range-input',
      innerHTML: `
        <input type="text" class="date-range-field" placeholder="${this.placeholder}" readonly>
        <button class="date-range-toggle" type="button">📅</button>
      `
    });
    
    // Календарь
    this.calendar = createElement('div', {
      className: 'date-range-calendar',
      style: 'display: none;'
    });
    
    this.container.appendChild(this.input);
    this.container.appendChild(this.calendar);
    
    this.renderCalendar();
  }
  
  renderCalendar() {
    const monthNames = [
      'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
      'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
    ];
    
    const firstDay = new Date(this.currentYear, this.currentMonthIndex, 1);
    const lastDay = new Date(this.currentYear, this.currentMonthIndex + 1, 0);
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - firstDay.getDay());
    
    const days = [];
    const today = new Date();
    
    // Генерируем 42 дня (6 недель)
    for (let i = 0; i < 42; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);
      
      const isCurrentMonth = date.getMonth() === this.currentMonthIndex;
      const isToday = this.isSameDay(date, today);
      const isSelected = this.isDateSelected(date);
      const isInRange = this.isDateInRange(date);
      
      days.push({
        date: new Date(date),
        isCurrentMonth,
        isToday,
        isSelected,
        isInRange
      });
    }
    
    this.calendar.innerHTML = `
      <div class="calendar-header">
        <button class="calendar-nav calendar-prev" type="button">‹</button>
        <div class="calendar-month-year">${monthNames[this.currentMonthIndex]} ${this.currentYear}</div>
        <button class="calendar-nav calendar-next" type="button">›</button>
      </div>
      <div class="calendar-weekdays">
        <div class="weekday">Пн</div>
        <div class="weekday">Вт</div>
        <div class="weekday">Ср</div>
        <div class="weekday">Чт</div>
        <div class="weekday">Пт</div>
        <div class="weekday">Сб</div>
        <div class="weekday">Вс</div>
      </div>
      <div class="calendar-days">
        ${days.map(day => `
          <button 
            class="calendar-day ${day.isCurrentMonth ? 'current-month' : 'other-month'} 
                   ${day.isToday ? 'today' : ''} 
                   ${day.isSelected ? 'selected' : ''} 
                   ${day.isInRange ? 'in-range' : ''}"
            data-date="${day.date.toISOString().split('T')[0]}"
            type="button"
          >
            ${day.date.getDate()}
          </button>
        `).join('')}
      </div>
      <div class="calendar-actions">
        <button class="calendar-clear" type="button">Очистить</button>
        <button class="calendar-apply" type="button">Применить</button>
      </div>
    `;
  }
  
  setupEventListeners() {
    // Переключение календаря
    const toggle = this.input.querySelector('.date-range-toggle');
    toggle.addEventListener('click', () => this.toggle());
    
    // Навигация по месяцам
    this.calendar.addEventListener('click', (e) => {
      if (e.target.classList.contains('calendar-prev')) {
        this.previousMonth();
      } else if (e.target.classList.contains('calendar-next')) {
        this.nextMonth();
      } else if (e.target.classList.contains('calendar-day')) {
        this.selectDate(e.target.dataset.date);
      } else if (e.target.classList.contains('calendar-clear')) {
        this.clear();
      } else if (e.target.classList.contains('calendar-apply')) {
        this.apply();
      }
    });
    
    // Закрытие при клике вне календаря
    document.addEventListener('click', (e) => {
      if (!this.container.contains(e.target)) {
        this.close();
      }
    });
  }
  
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
  
  open() {
    this.isOpen = true;
    this.calendar.style.display = 'block';
    this.input.classList.add('active');
    
    // Позиционируем календарь
    const rect = this.container.getBoundingClientRect();
    this.calendar.style.position = 'absolute';
    this.calendar.style.top = '100%';
    this.calendar.style.left = '0';
    this.calendar.style.zIndex = '1000';
  }
  
  close() {
    this.isOpen = false;
    this.calendar.style.display = 'none';
    this.input.classList.remove('active');
  }
  
  previousMonth() {
    this.currentMonthIndex--;
    if (this.currentMonthIndex < 0) {
      this.currentMonthIndex = 11;
      this.currentYear--;
    }
    this.renderCalendar();
  }
  
  nextMonth() {
    this.currentMonthIndex++;
    if (this.currentMonthIndex > 11) {
      this.currentMonthIndex = 0;
      this.currentYear++;
    }
    this.renderCalendar();
  }
  
  selectDate(dateString) {
    const date = new Date(dateString);
    
    if (!this.selectedStart) {
      // Первый клик - выбираем начальную дату
      this.selectedStart = date;
      this.selectedEnd = null;
    } else if (this.selectedStart && !this.selectedEnd) {
      // Второй клик - выбираем конечную дату
      if (date < this.selectedStart) {
        this.selectedEnd = this.selectedStart;
        this.selectedStart = date;
      } else {
        this.selectedEnd = date;
      }
      // Автоматически применяем фильтр после выбора обеих дат
      this.apply();
    } else {
      // Третий клик - начинаем новый выбор
      this.selectedStart = date;
      this.selectedEnd = null;
    }
    
    this.updateInput();
    this.renderCalendar();
  }
  
  updateInput() {
    const field = this.input.querySelector('.date-range-field');
    
    if (this.selectedStart && this.selectedEnd) {
      const startStr = this.selectedStart.toLocaleDateString('ru-RU');
      const endStr = this.selectedEnd.toLocaleDateString('ru-RU');
      field.value = `${startStr} — ${endStr}`;
    } else if (this.selectedStart) {
      const startStr = this.selectedStart.toLocaleDateString('ru-RU');
      field.value = `от ${startStr} (выберите конечную дату)`;
    } else {
      field.value = '';
    }
  }
  
  apply() {
    const range = {
      start: this.selectedStart,
      end: this.selectedEnd,
      startString: this.selectedStart ? this.selectedStart.toISOString().split('T')[0] : '',
      endString: this.selectedEnd ? this.selectedEnd.toISOString().split('T')[0] : ''
    };
    
    console.log('DateRangePicker: Applying date range:', range);
    this.onChange(range);
    this.close();
  }
  
  clear() {
    this.selectedStart = null;
    this.selectedEnd = null;
    this.updateInput();
    this.renderCalendar();
    this.onChange({
      start: null,
      end: null,
      startString: '',
      endString: ''
    });
  }
  
  isSameDay(date1, date2) {
    return date1.getDate() === date2.getDate() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getFullYear() === date2.getFullYear();
  }
  
  isDateInRange(date) {
    if (!this.selectedStart || !this.selectedEnd) return false;
    return date > this.selectedStart && date < this.selectedEnd;
  }
  
  setValue(startDate, endDate) {
    this.selectedStart = startDate ? new Date(startDate) : null;
    this.selectedEnd = endDate ? new Date(endDate) : null;
    this.updateInput();
    this.renderCalendar();
  }
  
  getValue() {
    return {
      start: this.selectedStart,
      end: this.selectedEnd,
      startString: this.selectedStart ? this.selectedStart.toISOString().split('T')[0] : '',
      endString: this.selectedEnd ? this.selectedEnd.toISOString().split('T')[0] : ''
    };
  }
}
