// background.js (MV3 service worker)
// Core session management, file IO, export/import ZIP (store-only)

import { getRootDirectoryHandle, setRootDirectoryHandle, ensurePermission } from './src/utils/db.js';
import { zipFiles, uint8ArrayToBase64 } from './src/utils/zip.js';
import { StorageService } from './src/services/StorageService.js';


const STORAGE_KEYS = {
  activeSessionId: 'activeSessionId',
  activeSessionTitle: 'activeSessionTitle'
};

// Initialize storage service
const storageService = new StorageService();

// Initialize directory handle on startup
async function initializeDirectoryHandle() {
  try {
    await storageService.initialize();
    if (storageService.isWorkFolderSelected()) {
      console.log('Background: Work folder is selected, but directory handle needs to be set by user');
      // Directory handle will be set when user selects folder in options
    } else {
      console.log('Background: No work folder selected, user needs to configure');
    }
  } catch (error) {
    console.log('Background: Directory handle not initialized:', error.message);
  }
}

// Initialize on startup
initializeDirectoryHandle();

// Utilities
function getBrowserInfo() {
  const ua = navigator.userAgent;
  let chromeVersion = 'Chrome';
  const match = ua.match(/Chrome\/([0-9.]+)/);
  if (match) chromeVersion = `Chrome ${match[1]}`;
  return chromeVersion;
}

function getOsInfo() {
  return new Promise((resolve) => {
    chrome.runtime.getPlatformInfo((info) => {
      resolve(info.os);
    });
  });
}

function nowIso() {
  return new Date().toISOString();
}

function generateSessionId() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const id = `session_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
  return id;
}

function generateRecordId() {
  return `rec_${Math.random().toString(36).slice(2, 10)}`;
}

async function getActiveSessionMeta() {
  const { [STORAGE_KEYS.activeSessionId]: id, [STORAGE_KEYS.activeSessionTitle]: title } = await chrome.storage.local.get([STORAGE_KEYS.activeSessionId, STORAGE_KEYS.activeSessionTitle]);
  return { id: id || null, title: title || null };
}

async function setActiveSessionMeta(id, title) {
  await chrome.storage.local.set({ [STORAGE_KEYS.activeSessionId]: id, [STORAGE_KEYS.activeSessionTitle]: title });
}


async function readSettings() {
  try {
    const settings = await chrome.storage.local.get([
      'workFolderPath',
      'workFolderSelected',
      'compressionLevel',
      'imageQuality',
      'maxImageSize'
    ]);
    return settings;
  } catch (error) {
    console.error('Background: Error reading settings:', error);
    return {};
  }
}

// Message routing
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      console.log('Background: received message:', message.type);
      switch (message.type) {
        case 'init-root': {
          // message.handle is not passed from background; options page sets it via db helper
          const settings = await readSettings();
          sendResponse({ ok: true, settings });
          break;
        }
        case 'get-active-session': {
          const meta = await getActiveSessionMeta();
          let session = null;
          if (meta.id) {
            try {
              // Читаем сессию из chrome.storage.local
              const sessions = await chrome.storage.local.get('sessions');
              session = sessions.sessions?.find(s => s.id === meta.id);
            } catch (error) {
              console.error('Background: Error getting active session:', error);
            }
          }
          sendResponse({ ok: true, meta, session });
          break;
        }
        case 'get-session': {
          const { sessionId } = message;
          try {
            // Читаем сессию из chrome.storage.local
            const sessions = await chrome.storage.local.get('sessions');
            const session = sessions.sessions?.find(s => s.id === sessionId);
            
            if (!session) {
              throw new Error('Session not found');
            }
            
            sendResponse({ ok: true, session });
          } catch (error) {
            console.error('Background: Error getting session:', error);
            sendResponse({ ok: false, error: error.message });
          }
          break;
        }
        case 'export-session-zip': {
          console.log('Background: export-session-zip message received:', message);
          try {
            const { sessionId } = message;
            console.log('Background: sessionId:', sessionId);
            
            // Read session from chrome.storage.local instead of file system
            const sessions = await chrome.storage.local.get('sessions');
            const session = sessions.sessions?.find(s => s.id === sessionId);
            console.log('Background: session found:', session);
            if (!session) throw new Error('Session not found');
          // Collect files
          const files = [];
          const sessionJson = new TextEncoder().encode(JSON.stringify(session, null, 2));
          files.push({ path: `${sessionId}/session.json`, data: sessionJson });
          
          // Process screenshots from records
          for (const rec of session.records) {
            if (rec.screenshots && rec.screenshots.length > 0) {
              for (let i = 0; i < rec.screenshots.length; i++) {
                const screenshot = rec.screenshots[i];
                if (screenshot.data) {
                  // Convert array of numbers to Uint8Array
                  const data = new Uint8Array(screenshot.data);
                  const fileName = `screenshot_${i + 1}.png`;
                  files.push({ path: `${sessionId}/${fileName}`, data });
                }
              }
            }
          }
          
          console.log('Background: files to archive:', files.length);
          const archive = zipFiles(files);
          console.log('Background: starting download for', `${sessionId}.json`);
          
          // Send archive data back to the sender
          sendResponse({ 
            ok: true, 
            zipData: Array.from(archive),
            filename: `${sessionId}.json`
          });
          console.log('Background: download completed');
          } catch (error) {
            console.error('Background: export error:', error);
            sendResponse({ ok: false, error: error.message || 'Export failed' });
          }
          break;
        }
        case 'import-session-json': {
          const { data } = message; // ArrayBuffer
          console.log('Background: Import data length:', data.length);
          
          const jsonString = new TextDecoder().decode(new Uint8Array(data));
          console.log('Background: JSON string length:', jsonString.length);
          
          const archive = JSON.parse(jsonString);
          console.log('Background: Archive format:', archive.format);
          console.log('Background: Archive files count:', archive.files?.length);
          
          if (archive.format !== 'exploratory-testing-archive') {
            throw new Error('Invalid archive format');
          }
          
          const files = archive.files.map((file, index) => {
            console.log(`Background: Processing file ${index}:`, file.path, 'type:', file.type, 'data length:', file.data?.length);
            
            let data;
            if (file.type === 'json') {
              // For JSON files, convert string back to Uint8Array
              data = new TextEncoder().encode(file.data);
            } else if (file.type === 'binary') {
              // For binary files, convert array back to Uint8Array
              data = new Uint8Array(file.data);
            } else {
              // Fallback for old format - try to handle as base64
              try {
                let base64 = file.data;
                if (file.data.includes(',')) {
                  base64 = file.data.split(',')[1];
                }
                const binaryString = atob(base64);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                  bytes[i] = binaryString.charCodeAt(i);
                }
                data = bytes;
              } catch (error) {
                console.error('Background: Failed to decode base64, skipping file:', file.path);
                return null; // Skip this file
              }
            }
            
            return {
              path: file.path,
              data: data
            };
          }).filter(file => file !== null); // Remove null entries
          // Expect structure session_<ts>/session.json and screenshots/*
          const topLevel = new Set();
          for (const f of files) {
            const seg = f.path.split('/')[0];
            if (seg) topLevel.add(seg);
          }
          if (topLevel.size !== 1) throw new Error('Invalid ZIP structure');
          const [sessionDir] = [...topLevel];
          const sessionJsonFile = files.find(f => f.path === `${sessionDir}/session.json`);
          if (!sessionJsonFile) throw new Error('session.json missing');
          const session = JSON.parse(new TextDecoder().decode(sessionJsonFile.data));
          const targetId = session.id || sessionDir;
          await ensureSessionDirectory(targetId);
          // write screenshots first and collect names
          const present = new Set();
          console.log('Background: Processing screenshots, total files:', files.length);
          for (const f of files) {
            console.log('Background: Processing file:', f.path, 'type:', f.path.endsWith('.json') ? 'json' : 'screenshot');
            // Handle both old format (screenshots/) and new format (direct files)
            if (f.path.startsWith(`${sessionDir}/screenshots/`)) {
              const name = f.path.substring(`${sessionDir}/screenshots/`.length);
              console.log('Background: Old format screenshot:', name);
              await writeScreenshotFile(targetId, name, f.data);
              present.add(name);
            } else if (f.path.startsWith(`${sessionDir}/`) && !f.path.endsWith('.json')) {
              // New format: screenshot files directly in session folder
              const name = f.path.substring(`${sessionDir}/`.length);
              console.log('Background: New format screenshot:', name);
              await writeScreenshotFile(targetId, name, f.data);
              present.add(name);
            }
          }
          console.log('Background: Screenshots processed:', Array.from(present));
          // normalize record screenshot refs to existing files
          if (Array.isArray(session.records)) {
            for (const rec of session.records) {
              const normalized = [];
              if (Array.isArray(rec.screenshots)) {
                for (const p of rec.screenshots) {
                  const nm = String(p || '').replace(/^screenshots\//, '');
                  if (present.has(nm)) normalized.push(`screenshots/${nm}`);
                }
              } else if (rec.screenshot) {
                const nm = String(rec.screenshot).replace(/^screenshots\//, '');
                if (present.has(nm)) normalized.push(`screenshots/${nm}`);
              }
              
              // If no screenshots found in old format, try to match by filename
              if (normalized.length === 0 && present.size > 0) {
                // Try to find screenshots by matching filenames
                const presentArray = Array.from(present);
                for (let i = 0; i < presentArray.length; i++) {
                  normalized.push(`screenshots/${presentArray[i]}`);
                }
              }
              
              rec.screenshots = normalized;
              rec.screenshot = normalized[0] || null;
            }
          }
          await writeSessionJson(targetId, session);
          
          // Also save to chrome.storage.local for UI compatibility
          const sessions = await chrome.storage.local.get('sessions');
          const allSessions = sessions.sessions || [];
          
          // Remove existing session with same ID if exists
          const existingIndex = allSessions.findIndex(s => s.id === targetId);
          if (existingIndex !== -1) {
            allSessions.splice(existingIndex, 1);
          }
          
          // Add new session
          allSessions.push(session);
          
          // Save to storage
          await chrome.storage.local.set({ sessions: allSessions });
          
          sendResponse({ ok: true, sessionId: targetId });
          break;
        }
        // removed: read-screenshot-data (screenshots are read directly from FS in UI)
        case 'folder-selected': {
          try {
            const { folderName } = message;
            console.log('Background: Folder selected:', folderName);
            
            // Проверяем настройки
            const settings = await chrome.storage.local.get(['workFolderPath', 'workFolderSelected']);
            if (settings.workFolderSelected && settings.workFolderPath) {
              console.log('Background: Work folder settings updated:', settings.workFolderPath);
            } else {
              console.log('Background: Work folder settings not found');
            }
            
            sendResponse({ ok: true });
          } catch (error) {
            console.error('Background: Error handling folder selection:', error);
            sendResponse({ ok: false, error: error.message });
          }
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (error) {
      sendResponse({ ok: false, error: error.message || String(error) });
    }
  })();
  return true; // async
});



