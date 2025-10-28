/**
 * Skeleton Loading Component
 */

export class Skeleton {
  static createSkeleton(type, options = {}) {
    const skeletons = {
      card: this.createCardSkeleton(options),
      list: this.createListSkeleton(options),
      modal: this.createModalSkeleton(options),
      table: this.createTableSkeleton(options),
      form: this.createFormSkeleton(options)
    };
    
    return skeletons[type] || '';
  }
  
  static createCardSkeleton(options = {}) {
    const { count = 1, showImage = true, showActions = true } = options;
    
    let cards = '';
    for (let i = 0; i < count; i++) {
      cards += `
        <div class="skeleton-card">
          ${showImage ? '<div class="skeleton-image"></div>' : ''}
          <div class="skeleton-content">
            <div class="skeleton-line skeleton-title"></div>
            <div class="skeleton-line skeleton-description"></div>
            <div class="skeleton-line skeleton-description short"></div>
            ${showActions ? '<div class="skeleton-actions"><div class="skeleton-button"></div><div class="skeleton-button"></div></div>' : ''}
          </div>
        </div>
      `;
    }
    
    return cards;
  }
  
  static createListSkeleton(options = {}) {
    const { count = 5, showAvatar = true } = options;
    
    let items = '';
    for (let i = 0; i < count; i++) {
      items += `
        <div class="skeleton-list-item">
          ${showAvatar ? '<div class="skeleton-avatar"></div>' : ''}
          <div class="skeleton-content">
            <div class="skeleton-line"></div>
            <div class="skeleton-line short"></div>
          </div>
        </div>
      `;
    }
    
    return items;
  }
  
  static createModalSkeleton(options = {}) {
    return `
      <div class="skeleton-modal">
        <div class="skeleton-modal-header">
          <div class="skeleton-line skeleton-title"></div>
          <div class="skeleton-button"></div>
        </div>
        <div class="skeleton-modal-body">
          <div class="skeleton-line"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line short"></div>
          <div class="skeleton-image"></div>
        </div>
        <div class="skeleton-modal-footer">
          <div class="skeleton-button"></div>
          <div class="skeleton-button"></div>
        </div>
      </div>
    `;
  }
  
  static createTableSkeleton(options = {}) {
    const { rows = 5, columns = 4 } = options;
    
    let table = '<div class="skeleton-table">';
    for (let i = 0; i < rows; i++) {
      table += '<div class="skeleton-table-row">';
      for (let j = 0; j < columns; j++) {
        table += '<div class="skeleton-line"></div>';
      }
      table += '</div>';
    }
    table += '</div>';
    
    return table;
  }
  
  static createFormSkeleton(options = {}) {
    const { fields = 4 } = options;
    
    let form = '<div class="skeleton-form">';
    for (let i = 0; i < fields; i++) {
      form += `
        <div class="skeleton-form-field">
          <div class="skeleton-line short"></div>
          <div class="skeleton-input"></div>
        </div>
      `;
    }
    form += '<div class="skeleton-button"></div></div>';
    
    return form;
  }
  
  static show(element, skeletonType, options = {}) {
    if (element) {
      element.innerHTML = this.createSkeleton(skeletonType, options);
      element.classList.add('skeleton-loading');
    }
  }
  
  static hide(element) {
    if (element) {
      element.classList.remove('skeleton-loading');
    }
  }
}
