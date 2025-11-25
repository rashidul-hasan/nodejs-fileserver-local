const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const dgram = require('dgram');
const readline = require('readline');

const app = express();
const HTTP_PORT = 3000;
const DISCOVERY_PORT = 3001;
const FILES_DIR = path.join(__dirname, 'shared_files');

let SERVER_NAME = 'My File Server';

// Create shared_files directory if it doesn't exist
async function initDirectory() {
  try {
    await fs.access(FILES_DIR);
  } catch {
    await fs.mkdir(FILES_DIR);
    console.log(`📁 Created directory: ${FILES_DIR}`);
  }
}

// Get local IP address
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// Ask for server name
function askServerName() {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    rl.question('Enter server name (press Enter for "My File Server"): ', (answer) => {
      rl.close();
      resolve(answer.trim() || 'My File Server');
    });
  });
}

// UDP Discovery Server
function startDiscoveryServer(serverIP) {
  const server = dgram.createSocket('udp4');

  server.on('message', (msg, rinfo) => {
    const message = msg.toString();
    
    if (message === 'FILE_SERVER_DISCOVERY') {
      const response = JSON.stringify({
        name: SERVER_NAME,
        ip: serverIP,
        port: HTTP_PORT
      });
      
      server.send(response, rinfo.port, rinfo.address, (err) => {
        if (!err) {
          console.log(`📡 Discovery request from ${rinfo.address}`);
        }
      });
    }
  });

  server.on('listening', () => {
    const address = server.address();
    console.log(`🔍 Discovery server listening on port ${address.port}`);
  });

  server.bind(DISCOVERY_PORT);
}

// Get file stats with metadata
async function getFiles() {
  const files = await fs.readdir(FILES_DIR);
  const fileStats = await Promise.all(
    files.map(async (file) => {
      const filePath = path.join(FILES_DIR, file);
      const stats = await fs.stat(filePath);
      return {
        name: file,
        size: stats.size,
        modified: stats.mtime.getTime(),
        isDirectory: stats.isDirectory()
      };
    })
  );
  
  return fileStats
    .filter(f => !f.isDirectory)
    .sort((a, b) => b.modified - a.modified);
}

// Format file size
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// API endpoint for file list
app.get('/api/files', async (req, res) => {
  try {
    const files = await getFiles();
    res.json({ files });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

// API endpoint for server info
app.get('/api/info', (req, res) => {
  res.json({ name: SERVER_NAME });
});

// Serve the main page
app.get('/', async (req, res) => {
  const files = await getFiles();
  
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${SERVER_NAME}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      padding: 20px;
    }
    
    .container {
      max-width: 800px;
      margin: 0 auto;
    }
    
    .header {
      background: white;
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 20px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    
    h1 {
      color: #667eea;
      font-size: 28px;
      margin-bottom: 8px;
    }
    
    .subtitle {
      color: #666;
      font-size: 14px;
    }
    
    .file-list {
      background: white;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    
    .file-item {
      display: flex;
      align-items: center;
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      text-decoration: none;
      color: inherit;
      transition: background 0.2s;
    }
    
    .file-item:last-child {
      border-bottom: none;
    }
    
    .file-item:active {
      background: #f8f9ff;
    }
    
    .file-icon {
      width: 48px;
      height: 48px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      margin-right: 16px;
      flex-shrink: 0;
    }
    
    .file-info {
      flex: 1;
      min-width: 0;
    }
    
    .file-name {
      font-weight: 600;
      font-size: 16px;
      color: #333;
      margin-bottom: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    
    .file-meta {
      font-size: 13px;
      color: #999;
    }
    
    .download-icon {
      font-size: 24px;
      color: #667eea;
      margin-left: 12px;
    }
    
    .empty-state {
      padding: 60px 20px;
      text-align: center;
      color: #999;
    }
    
    .empty-state-icon {
      font-size: 64px;
      margin-bottom: 16px;
      opacity: 0.5;
    }
    
    .refresh-btn {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 56px;
      height: 56px;
      background: white;
      border-radius: 50%;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      border: none;
      font-size: 24px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s;
    }
    
    .refresh-btn:active {
      transform: scale(0.95);
    }
    
    @media (max-width: 600px) {
      body {
        padding: 12px;
      }
      
      .header {
        padding: 20px;
      }
      
      h1 {
        font-size: 24px;
      }
      
      .file-item {
        padding: 14px 16px;
      }
      
      .file-icon {
        width: 44px;
        height: 44px;
        font-size: 20px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📱 ${SERVER_NAME}</h1>
      <p class="subtitle">${files.length} file${files.length !== 1 ? 's' : ''} available</p>
    </div>
    
    <div class="file-list">
      ${files.length === 0 ? `
        <div class="empty-state">
          <div class="empty-state-icon">📭</div>
          <p>No files yet</p>
          <p style="font-size: 13px; margin-top: 8px;">Drop files in the shared_files folder</p>
        </div>
      ` : files.map(file => {
        const ext = path.extname(file.name).toLowerCase();
        const icons = {
          '.pdf': '📄', '.doc': '📄', '.docx': '📄',
          '.jpg': '🖼️', '.jpeg': '🖼️', '.png': '🖼️', '.gif': '🖼️',
          '.mp4': '🎥', '.mov': '🎥', '.avi': '🎥',
          '.mp3': '🎵', '.wav': '🎵', '.m4a': '🎵',
          '.zip': '📦', '.rar': '📦', '.7z': '📦',
          '.txt': '📝', '.md': '📝'
        };
        const icon = icons[ext] || '📎';
        const date = new Date(file.modified).toLocaleDateString('en-US', {
          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        
        return `
          <a href="/download/${encodeURIComponent(file.name)}" class="file-item" download>
            <div class="file-icon">${icon}</div>
            <div class="file-info">
              <div class="file-name">${file.name}</div>
              <div class="file-meta">${formatSize(file.size)} • ${date}</div>
            </div>
            <div class="download-icon">⬇️</div>
          </a>
        `;
      }).join('')}
    </div>
  </div>
  
  <button class="refresh-btn" onclick="location.reload()">🔄</button>
</body>
</html>
  `;
  
  res.send(html);
});

// Download endpoint
app.get('/download/:filename', async (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(FILES_DIR, filename);
  
  try {
    await fs.access(filePath);
    res.download(filePath);
  } catch {
    res.status(404).send('File not found');
  }
});

// Start server
async function start() {
  await initDirectory();
  
  SERVER_NAME = await askServerName();
  
  const localIP = getLocalIP();
  
  app.listen(HTTP_PORT, '0.0.0.0', () => {
    console.log('\n🚀 File Server Running!\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📱 Server Name: ${SERVER_NAME}`);
    console.log(`🌐 Access from your phone:`);
    console.log(`   http://${localIP}:${HTTP_PORT}`);
    console.log(`💻 Local access:`);
    console.log(`   http://localhost:${HTTP_PORT}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`\n📁 Drop files here: ${FILES_DIR}\n`);
  });
  
  startDiscoveryServer(localIP);
}

start().catch(console.error);