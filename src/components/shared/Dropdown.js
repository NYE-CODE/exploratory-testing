/**
 * Dropdown component
 */

import { createElement, addEventListener, $ } from '../../utils/dom.js';

export class Dropdown {
  constructor(options = {}) {
    this.options = {
      items: [], // Array of { value, text, disabled }
      placeholder: 'Select...',
      value: '',
      disabled: false,
      className: '',
      onChange: null,
      ...options
    };
    
    this.element = null;
    this.select = null;
    this.cleanup = null;
  }
  
  render() {
    const { items, placeholder, value, disabled, className, onChange } = this.options;
    
    this.element = createElement('div', {
      className: `dropdown-container ${className}`.trim()
    });
    
    this.select = createElement('select', {
      className: 'dropdown-select',
      disabled: disabled
    });
    
    // Add placeholder option
    if (placeholder) {
      const placeholderOption = createElement('option', {
        value: '',
        disabled: true,
        selected: !value
      }, placeholder);
      this.select.appendChild(placeholderOption);
    }
    
    // Add items
    items.forEach(item => {
      const option = createElement('option', {
        value: item.value,
        disabled: item.disabled || false,
        selected: item.value === value
      }, item.text);
      this.select.appendChild(option);
    });
    
    this.element.appendChild(this.select);
    
    // Add event listener
    if (onChange) {
      this.cleanup = addEventListener(this.select, 'change', (e) => {
        onChange(e.target.value);
      });
    }
    
    return this.element;
  }
  
  getValue() {
    return this.select ? this.select.value : '';
  }
  
  setValue(value) {
    if (this.select) {
      this.select.value = value;
    }
  }
  
  updateItems(items) {
    this.options.items = items;
    
    if (this.select) {
      // Clear existing options except placeholder
      const placeholder = this.select.querySelector('option[disabled]');
      this.select.innerHTML = '';
      
      if (placeholder) {
        this.select.appendChild(placeholder);
      }
      
      // Add new items
      items.forEach(item => {
        const option = createElement('option', {
          value: item.value,
          disabled: item.disabled || false,
          selected: item.value === this.getValue()
        }, item.text);
        this.select.appendChild(option);
      });
    }
  }
  
  destroy() {
    if (this.cleanup) {
      this.cleanup();
    }
  }
}
