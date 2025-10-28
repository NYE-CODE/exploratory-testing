/**
 * Button component
 */

import { createElement, addEventListener } from '../../utils/dom.js';

export class Button {
  constructor(options = {}) {
    this.options = {
      text: '',
      icon: null,
      variant: 'default', // default, primary, danger, success
      size: 'medium', // small, medium, large
      disabled: false,
      className: '',
      onClick: null,
      ...options
    };
    
    this.element = null;
    this.cleanup = null;
  }
  
  render() {
    const { text, icon, variant, size, disabled, className, onClick } = this.options;
    
    const classes = [
      'btn',
      variant !== 'default' ? `btn-${variant}` : '',
      size !== 'medium' ? `btn-${size}` : '',
      className
    ].filter(Boolean).join(' ');
    
    this.element = createElement('button', {
      className: classes,
      disabled: disabled
    }, text);
    
    if (icon) {
      const iconElement = createElement('span', { className: 'btn-icon' }, icon);
      this.element.insertBefore(iconElement, this.element.firstChild);
    }
    
    if (onClick) {
      this.cleanup = addEventListener(this.element, 'click', onClick);
    }
    
    return this.element;
  }
  
  update(options) {
    this.options = { ...this.options, ...options };
    
    if (this.element) {
      const { text, icon, variant, size, disabled, className } = this.options;
      
      const classes = [
        'btn',
        variant !== 'default' ? `btn-${variant}` : '',
        size !== 'medium' ? `btn-${size}` : '',
        className
      ].filter(Boolean).join(' ');
      
      this.element.className = classes;
      this.element.disabled = disabled;
      this.element.textContent = text;
    }
  }
  
  destroy() {
    if (this.cleanup) {
      this.cleanup();
    }
  }
}
