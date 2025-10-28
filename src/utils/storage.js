/**
 * Storage utilities
 */

/**
 * Get item from storage
 * @param {string} key - Storage key
 * @param {*} defaultValue - Default value
 * @returns {Promise<*>} Stored value or default
 */
export async function getStorageItem(key, defaultValue = null) {
  try {
    const result = await chrome.storage.local.get([key]);
    return result[key] !== undefined ? result[key] : defaultValue;
  } catch (error) {
    console.error('Error getting storage item:', error);
    return defaultValue;
  }
}

/**
 * Set item in storage
 * @param {string} key - Storage key
 * @param {*} value - Value to store
 * @returns {Promise<boolean>} Success status
 */
export async function setStorageItem(key, value) {
  try {
    await chrome.storage.local.set({ [key]: value });
    return true;
  } catch (error) {
    console.error('Error setting storage item:', error);
    return false;
  }
}

/**
 * Remove item from storage
 * @param {string} key - Storage key
 * @returns {Promise<boolean>} Success status
 */
export async function removeStorageItem(key) {
  try {
    await chrome.storage.local.remove([key]);
    return true;
  } catch (error) {
    console.error('Error removing storage item:', error);
    return false;
  }
}

/**
 * Clear all storage
 * @returns {Promise<boolean>} Success status
 */
export async function clearStorage() {
  try {
    await chrome.storage.local.clear();
    return true;
  } catch (error) {
    console.error('Error clearing storage:', error);
    return false;
  }
}

/**
 * Get all storage items
 * @returns {Promise<Object>} All storage items
 */
export async function getAllStorageItems() {
  try {
    return await chrome.storage.local.get();
  } catch (error) {
    console.error('Error getting all storage items:', error);
    return {};
  }
}

/**
 * Local storage fallback
 */
export const localStorage = {
  getItem: (key) => {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      console.error('Error getting localStorage item:', error);
      return null;
    }
  },
  
  setItem: (key, value) => {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      console.error('Error setting localStorage item:', error);
      return false;
    }
  },
  
  removeItem: (key) => {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch (error) {
      console.error('Error removing localStorage item:', error);
      return false;
    }
  },
  
  clear: () => {
    try {
      window.localStorage.clear();
      return true;
    } catch (error) {
      console.error('Error clearing localStorage:', error);
      return false;
    }
  }
};
