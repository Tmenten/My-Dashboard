# AI Assistant Dashboard

An Electron.js application that provides a personal dashboard for managing agenda, news, and emails.

## Features

- **Agenda Management**: View and manage your schedule
- **News Feed**: Stay updated with latest news
- **Email Management**: Access your emails
- **Cross-Platform**: Works on Windows, macOS, and Linux

## Technologies Used

- Electron.js (Desktop application framework)
- React (UI framework)
- Node.js (Backend runtime)
- CSS (Styling)

## Getting Started

### Prerequisites

- Node.js (version 14 or higher)

### Installation

1. Clone the repository
2. Install dependencies: `npm install`
3. Start the application: `npm start`

### Building for Production

To build the application for distribution:

```bash
npm run build
```

## Project Structure

```
ai-assistant-dashboard/
├── package.json
├── README.md
├── .gitignore
├── .npmrc
├── .eslintrc.json
├── .prettierrc
├── LICENSE
├── test.js
├── start.js
└── src/
    ├── main/
    │   └── main.js
    ├── renderer/
    │   ├── index.html
    │   └── renderer.js
    ├── components/
    │   └── Dashboard.jsx
    ├── api/
    │   └── DashboardAPI.js
    └── styles.css
```

## Development

### Running in Development Mode

```bash
npm start
```

### Building the Application

```bash
npm run build
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Electron.js for cross-platform desktop application framework
- React for the user interface
- Node.js for the backend runtime