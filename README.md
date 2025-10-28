# Exploratory Testing Extension

A Chrome Extension for exploratory testing with session management, record tracking, statistics, and export/import functionality.

## Features

- **Session Management**: Create, manage, and switch between testing sessions
- **Record Tracking**: Add bug reports, notes, ideas, and questions with screenshots
- **File System Storage**: Store data in user-selected folders using File System Access API
- **Statistics & Reports**: View session statistics with charts and data tables
- **Export/Import**: Export sessions as JSON archives and import them back
- **Internationalization**: Support for Russian and English languages
- **Theme Support**: Light and dark themes
- **Responsive Design**: Works on different screen sizes

## Project Structure

```
src/
├── components/          # UI Components
│   ├── popup/          # Main popup window
│   │   └── PopupApp.js # Popup logic and session/record creation
│   ├── options/        # Settings page
│   │   └── OptionsApp.js # Settings management
│   ├── recent/         # Records list page
│   │   └── RecentApp.js # Records viewing and editing
│   ├── report/         # Statistics page
│   │   └── ReportApp.js # Reports and analytics
│   └── shared/         # Shared components
│       ├── Button.js   # Button component
│       ├── Modal.js    # Modal dialog
│       ├── Dropdown.js # Dropdown component
│       ├── DateRangePicker.js # Date range picker
│       └── Skeleton.js # Loading skeleton
├── styles/             # CSS Styles
│   ├── themes/         # Theme definitions
│   │   └── base.css    # CSS variables and base styles
│   ├── components/     # Component-specific styles
│   │   ├── popup.css   # Popup styles
│   │   ├── options.css # Options page styles
│   │   ├── recent.css  # Records page styles
│   │   ├── report.css  # Reports page styles
│   │   └── skeleton.css # Loading skeleton styles
│   ├── shared/         # Shared styles
│   │   ├── buttons.css # Button styles
│   │   ├── forms.css   # Form styles
│   │   ├── cards.css   # Card styles
│   │   ├── navigation.css # Navigation styles
│   │   └── toast.css   # Toast notification styles
│   └── main.css        # Main stylesheet
├── services/           # Business Logic Services
│   ├── SessionService.js # Session and record management
│   ├── StorageService.js # File system storage management
│   ├── ThemeService.js   # Theme management
│   ├── LanguageService.js # Internationalization
│   ├── ToastService.js   # Toast notifications
│   └── LoadingService.js # Loading states and skeletons
├── utils/              # Utility Functions
│   ├── dom.js          # DOM manipulation utilities
│   ├── storage.js      # Chrome storage utilities
│   ├── theme.js        # Theme utilities
│   ├── db.js           # File system database utilities
│   ├── i18n.js         # Internationalization utilities
│   └── zip.js          # ZIP archive utilities
├── assets/             # Static assets
└── pages/              # HTML Pages
    ├── popup.html      # Main popup window
    ├── options.html    # Settings page
    ├── recent.html     # Records list page
    └── report.html     # Statistics page
```

## Core Services

### SessionService
Manages testing sessions and records with file system persistence.

```javascript
const sessionService = new SessionService(storageService);
await sessionService.init();

// Create a session
const session = await sessionService.createSession({
  title: 'My Testing Session',
  description: 'Testing the new feature'
});

// Add a record
const record = await sessionService.addRecord({
  type: 'bug',
  title: 'Found a bug',
  description: 'Button not working',
  url: 'https://example.com',
  tags: ['frontend', 'ui'],
  screenshots: [/* screenshot data */]
});
```

### StorageService
Handles file system access and user folder management.

```javascript
const storageService = new StorageService();
await storageService.initialize();

// Select work folder
await storageService.selectWorkFolder();

// Check if folder is selected
if (storageService.isWorkFolderSelected()) {
  // Folder is ready for use
}
```

### ThemeService
Manages application themes (light/dark).

```javascript
const themeService = new ThemeService();
await themeService.init();

// Set theme
themeService.setTheme('dark');

// Get current theme
const currentTheme = themeService.getCurrentTheme();
```

### LanguageService
Handles internationalization (Russian/English).

```javascript
const languageService = new LanguageService();
await languageService.init();

// Set language
await languageService.setLanguage('en');

// Translate text
const translated = languageService.translate('btn_create_session');
```

## Data Structure

### Session
```javascript
{
  id: 'session_2024-01-15_14-30',
  title: 'Session Title',
  description: 'Session description',
  createdAt: '2024-01-15T14:30:00.000Z',
  updatedAt: '2024-01-15T16:45:00.000Z',
  records: [/* array of records */]
}
```

### Record
```javascript
{
  id: 'rec_abc123def',
  type: 'bug', // 'bug', 'note', 'idea', 'question'
  title: 'Record Title',
  description: 'Detailed description',
  url: 'https://example.com/page',
  tags: ['frontend', 'ui', 'critical'],
  screenshots: ['screenshots/image1.png', 'screenshots/image2.png'],
  timestamp: '2024-01-15T15:30:00.000Z'
}
```

## File System Storage

The extension uses the File System Access API to store data in user-selected folders:

```
Selected Folder/
├── session_2024-01-15_14-30/
│   ├── session.json
│   └── screenshots/
│       ├── image1.png
│       └── image2.png
├── session_2024-01-16_09-15/
│   ├── session.json
│   └── screenshots/
│       └── screenshot.png
└── ...
```

## Installation & Development

1. **Load the extension in Chrome:**
   - Open Chrome and go to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select the project folder

2. **Configure storage:**
   - Click the extension icon to open the popup
   - Go to Settings (Options) page
   - Select a folder for storing sessions and data

3. **Start testing:**
   - Create a new session
   - Add records with screenshots
   - View statistics and export data

## Usage

### Creating Sessions
1. Open the extension popup
2. Click "Create Session"
3. Enter session title and description
4. Start adding records

### Adding Records
1. Select record type (Bug, Note, Idea, Question)
2. Enter title and description
3. Add screenshots by drag & drop or file selection
4. Add tags
5. Click "Add Record"

### Viewing Records
1. Go to "Session Records" page
2. Select a session from dropdown
3. Browse, filter, and search records
4. Edit or delete records as needed

### Statistics
1. Go to "Statistics" page
2. Select a session
3. View charts and data tables
4. Filter by date range

## Export/Import

### Export Session
1. Go to "Session Records" page
2. Select a session
3. Click "Export" button
4. Download JSON archive

### Import Session
1. Go to Settings page
2. Use "Import JSON" section
3. Select exported JSON file
4. Session will be imported and available

## Browser Compatibility

- **Chrome**: Full support (Manifest V3)
- **Edge**: Full support (Chromium-based)
- **Firefox**: Not supported (uses Chrome-specific APIs)

## Permissions

- `storage`: Store extension settings
- `downloads`: Export session data
- `tabs`: Get current page URL
- `activeTab`: Access current tab
- `scripting`: Inject content scripts
- `<all_urls>`: Access all websites for testing

## Technical Details

- **Manifest Version**: 3
- **Storage**: File System Access API + Chrome Storage
- **Architecture**: Service Worker + Content Scripts + Popup/Options Pages
- **Styling**: CSS Variables for theming
- **Internationalization**: Custom i18n system
- **File Format**: JSON archives for export/import

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is licensed under the MIT License.