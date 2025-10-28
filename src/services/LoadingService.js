/**
 * Loading Service - manages loading states and skeletons
 */

import { Skeleton } from '../components/shared/Skeleton.js';

export class LoadingService {
  constructor() {
    this.loadingStates = new Map();
    this.skeletonElements = new Map();
  }
  
  /**
   * Show loading state for an element
   * @param {string} key - Unique key for the loading state
   * @param {HTMLElement} element - Element to show skeleton in
   * @param {string} skeletonType - Type of skeleton to show
   * @param {Object} options - Options for skeleton
   */
  show(key, element, skeletonType = 'card', options = {}) {
    if (!element) return;
    
    // Store original content
    if (!this.skeletonElements.has(key)) {
      this.skeletonElements.set(key, {
        element,
        originalContent: element.innerHTML,
        skeletonType,
        options
      });
    }
    
    // Show skeleton
    Skeleton.show(element, skeletonType, options);
    this.loadingStates.set(key, true);
  }
  
  /**
   * Hide loading state for an element
   * @param {string} key - Unique key for the loading state
   * @param {string|HTMLElement} content - New content to show (optional)
   */
  hide(key, content = null) {
    const skeletonData = this.skeletonElements.get(key);
    if (!skeletonData) return;
    
    const { element } = skeletonData;
    
    // Hide skeleton
    Skeleton.hide(element);
    
    // Set new content or restore original
    if (content) {
      element.innerHTML = content;
    } else {
      element.innerHTML = skeletonData.originalContent;
    }
    
    // Clean up
    this.loadingStates.set(key, false);
    this.skeletonElements.delete(key);
  }
  
  /**
   * Check if element is loading
   * @param {string} key - Unique key for the loading state
   * @returns {boolean}
   */
  isLoading(key) {
    return this.loadingStates.get(key) || false;
  }
  
  /**
   * Show loading for records list
   * @param {HTMLElement} element - Records list element
   * @param {number} count - Number of skeleton cards to show
   */
  showRecordsList(element, count = 5) {
    this.show('records-list', element, 'card', { 
      count, 
      showImage: false, 
      showActions: true 
    });
  }
  
  /**
   * Show loading for session list
   * @param {HTMLElement} element - Session list element
   * @param {number} count - Number of skeleton items to show
   */
  showSessionList(element, count = 3) {
    this.show('session-list', element, 'list', { 
      count, 
      showAvatar: false 
    });
  }
  
  /**
   * Show loading for modal
   * @param {HTMLElement} element - Modal content element
   */
  showModal(element) {
    this.show('modal-content', element, 'modal');
  }
  
  /**
   * Show loading for table
   * @param {HTMLElement} element - Table element
   * @param {number} rows - Number of skeleton rows
   * @param {number} columns - Number of skeleton columns
   */
  showTable(element, rows = 5, columns = 4) {
    this.show('table', element, 'table', { rows, columns });
  }
  
  /**
   * Show loading for form
   * @param {HTMLElement} element - Form element
   * @param {number} fields - Number of skeleton fields
   */
  showForm(element, fields = 4) {
    this.show('form', element, 'form', { fields });
  }
  
  /**
   * Hide all loading states
   */
  hideAll() {
    for (const key of this.loadingStates.keys()) {
      this.hide(key);
    }
  }
  
  /**
   * Get loading state summary
   * @returns {Object}
   */
  getState() {
    return {
      loadingCount: this.loadingStates.size,
      loadingKeys: Array.from(this.loadingStates.keys()),
      skeletonCount: this.skeletonElements.size
    };
  }
}
