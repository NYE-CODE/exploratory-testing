/**
 * ZIP utilities for compression and decompression
 */

/**
 * Convert Uint8Array to base64 using chunked approach
 * @param {Uint8Array} data - Data to convert
 * @returns {string} Base64 string
 */
export function uint8ArrayToBase64(data) {
  // Limit data size to prevent URL length issues
  const maxSize = 100000; // 100KB limit for safety
  if (data.length > maxSize) {
    console.warn('Image too large, truncating to', maxSize, 'bytes');
    data = data.slice(0, maxSize);
  }
  
  // Simple approach - convert to binary string first
  let binaryString = '';
  for (let i = 0; i < data.length; i++) {
    binaryString += String.fromCharCode(data[i]);
  }
  
  return btoa(binaryString);
}

/**
 * Create JSON archive from files array
 * @param {Array} files - Array of {path, data} objects
 * @returns {Uint8Array} JSON archive data
 */
export function zipFiles(files) {
  // Create JSON archive with direct binary data
  const archive = {
    format: 'exploratory-testing-archive',
    version: '1.0',
    created: new Date().toISOString(),
    files: []
  };
  
  for (const file of files) {
    let data;
    let type;
    
    if (file.path.endsWith('.json')) {
      // For JSON files, store as string directly
      data = new TextDecoder().decode(file.data);
      type = 'json';
    } else {
      // For binary files, store as array of numbers (no base64!)
      data = Array.from(file.data);
      type = 'binary';
    }
    
    archive.files.push({
      path: file.path,
      size: file.data.length,
      data: data,
      type: type
    });
  }
  
  // Convert to JSON string and then to Uint8Array
  const jsonString = JSON.stringify(archive, null, 2);
  const jsonBytes = new TextEncoder().encode(jsonString);
  
  return new Uint8Array(jsonBytes);
}

