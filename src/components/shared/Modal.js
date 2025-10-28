/**
 * Modal component
 */

import { createElement, addEventListener, $ } from '../../utils/dom.js';

export class Modal {
  constructor(options = {}) {
    this.options = {
      title: '',
      content: '',
      size: 'medium', // small, medium, large
      closable: true,
      backdrop: true,
      className: '',
      actions: [], // Array of action buttons: [{text, className, onClick}]
      onClose: null,
      ...options
    };
    
    this.element = null;
    this.backdrop = null;
    this.cleanup = [];
  }
  
  render() {
    const { title, content, size, closable, backdrop, className } = this.options;
    
    // Create backdrop
    if (backdrop) {
      this.backdrop = createElement('div', {
        className: 'modal-backdrop',
        'aria-hidden': 'true'
      });
    }
    
    // Create modal
    this.element = createElement('div', {
      className: `modal ${size} ${className}`.trim()
    });
    
    const modalContent = createElement('div', {
      className: 'modal-content'
    });
    
    // Header
    if (title || closable) {
      const header = createElement('div', {
        className: 'modal-header'
      });
      
      if (title) {
        const titleElement = createElement('h3', {
          className: 'modal-title'
        }, title);
        header.appendChild(titleElement);
      }
      
      if (closable) {
        const closeBtn = createElement('button', {
          className: 'btn btn-icon btn-small modal-close',
          'aria-label': 'Close'
        }, '×');
        header.appendChild(closeBtn);
      }
      
      modalContent.appendChild(header);
    }
    
    // Body
    const body = createElement('div', {
      className: 'modal-body'
    });
    
    if (typeof content === 'string') {
      body.innerHTML = content;
    } else if (content instanceof Element) {
      body.appendChild(content);
    }
    
    modalContent.appendChild(body);
    
    // Footer (actions)
    if (this.options.actions && this.options.actions.length > 0) {
      const footer = createElement('div', {
        className: 'modal-footer'
      });
      
      this.options.actions.forEach(action => {
        const button = createElement('button', {
          className: action.className || 'btn'
        }, action.text || 'Action');
        
        if (action.onClick) {
          const cleanup = addEventListener(button, 'click', action.onClick);
          this.cleanup.push(cleanup);
        }
        
        footer.appendChild(button);
      });
      
      modalContent.appendChild(footer);
    }
    
    this.element.appendChild(modalContent);
    
    // Add event listeners
    this.addEventListeners();
    
    return this.element;
  }
  
  addEventListeners() {
    const { onClose } = this.options;
    
    // Close button
    const closeBtn = $('.modal-close', this.element);
    if (closeBtn) {
      const cleanup = addEventListener(closeBtn, 'click', () => {
        this.close();
      });
      this.cleanup.push(cleanup);
    }
    
    // Backdrop click
    if (this.backdrop) {
      const cleanup = addEventListener(this.backdrop, 'click', (e) => {
        if (e.target === this.backdrop) {
          this.close();
        }
      });
      this.cleanup.push(cleanup);
    }
    
    // Escape key
    const escapeHandler = (e) => {
      if (e.key === 'Escape') {
        this.close();
      }
    };
    
    const cleanup = addEventListener(document, 'keydown', escapeHandler);
    this.cleanup.push(cleanup);
    
    // Custom close handler
    if (onClose) {
      this.onClose = onClose;
    }
  }
  
  show() {
    if (this.backdrop) {
      document.body.appendChild(this.backdrop);
    }
    document.body.appendChild(this.element);
    
    // Focus management
    const focusableElements = this.element.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    
    if (focusableElements.length > 0) {
      focusableElements[0].focus();
    }
  }
  
  close() {
    if (this.element && this.element.parentNode) {
      this.element.parentNode.removeChild(this.element);
    }
    
    if (this.backdrop && this.backdrop.parentNode) {
      this.backdrop.parentNode.removeChild(this.backdrop);
    }
    
    // Cleanup event listeners
    this.cleanup.forEach(cleanup => cleanup());
    this.cleanup = [];
    
    // Call custom close handler
    if (this.onClose) {
      this.onClose();
    }
  }
  
  destroy() {
    this.close();
  }
}
