# 📱 File Server & Mobile Client

A beautiful, easy-to-use file sharing system that lets you drop files on your Mac and instantly access them from your mobile phone. Features automatic network discovery, no manual IP configuration needed!

## ✨ Features

### Server (Node.js)
- 🖥️ **Simple File Server** - Drop files in a folder and they're instantly available
- 🔍 **Auto-Discovery** - UDP broadcast for automatic network detection
- 📊 **File Management** - Automatic sorting by newest first
- 🎨 **Beautiful Web UI** - Access files from any browser
- 🌐 **Network Info** - Shows IP and port on startup
- 📝 **Custom Server Name** - Name your server for easy identification

### Mobile App (React Native Expo)
- 🔍 **Auto-Discovery** - Find servers on your network automatically
- 💾 **Recent Servers** - Stores last 5 connected servers
- 📱 **Native Experience** - Beautiful, responsive mobile UI
- ⬇️ **Easy Downloads** - One-tap file downloads
- 🔄 **Pull to Refresh** - Update file list instantly
- 🔀 **Server Switching** - Connect to multiple servers easily

## 📸 Screenshots

Server running on Mac with files ready to share. Mobile app showing discovered servers and file list with download options.

## 🚀 Quick Start

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn
- Expo CLI (for mobile app)
- Mac/PC and mobile device on the same WiFi network

## 🖥️ Server Setup

### 1. Install Dependencies

```bash
npm init -y
npm install express
```

### 2. Create Server

Save the server code as `server.js` in your project directory.

### 3. Run the Server

```bash
node server.js
```

You'll be prompted to enter a server name (or press Enter for default "My File Server").

### 4. Add Files

Drop any files into the `shared_files` folder that gets created automatically.

### 5. Access the Server

The terminal will display:
```
🚀 File Server Running!

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📱 Server Name: My File Server
🌐 Access from your phone:
   http://192.168.1.100:3000
💻 Local access:
   http://localhost:3000
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📁 Drop files here: /path/to/shared_files
🔍 Discovery server listening on port 3001
```

## 📱 Mobile App Setup

### 1. Create Expo Project

```bash
npx create-expo-app FileClient
cd FileClient
```

### 2. Install Dependencies

```bash
npx expo install expo-file-system expo-network @react-native-async-storage/async-storage
```

### 3. Replace App.js

Replace the contents of `App.js` with the provided React Native code.

### 4. Update app.json

Add the following configuration to your `app.json`:

```json
{
  "expo": {
    "name": "File Client",
    "slug": "file-client",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "light",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#667eea"
    },
    "ios": {
      "supportsTablet": true,
      "infoPlist": {
        "NSLocalNetworkUsageDescription": "This app needs access to discover file servers on your local network."
      }
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#667eea"
      },
      "permissions": [
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE"
      ]
    },
    "web": {
      "favicon": "./assets/favicon.png"
    }
  }
}
```

### 5. Run the App

```bash
npx expo start
```

Scan the QR code with Expo Go app (iOS) or Expo app (Android).

## 📖 How to Use

### First Time Setup

1. **Start the server** on your Mac/PC
   - Run `node server.js`
   - Enter a memorable server name
   - Note the IP address shown

2. **Open the mobile app**
   - Make sure you're on the same WiFi network
   - Tap "🔍 Discover Servers"
   - Wait a few seconds for discovery

3. **Connect to your server**
   - Select your server from the discovered list
   - The server will be saved to "Recent Servers"

### Daily Use

1. **Drop files** into the `shared_files` folder on your Mac/PC
2. **Open the app** on your phone
3. **Select from Recent Servers** (no need to discover again!)
4. **Tap any file** to download
5. **Pull down** to refresh the file list

### Managing Servers

- **Recent Servers**: Last 5 servers are automatically saved
- **Remove Server**: Tap the 🗑️ icon next to a recent server
- **Switch Servers**: Tap "Change Server" in the top right
- **Rediscover**: Tap "🔍 Discover Servers" to find new servers

## 🏗️ Project Structure

```
file-server/
├── server.js              # Node.js file server
├── shared_files/          # Auto-created folder for files
└── package.json

FileClient/
├── App.js                 # React Native mobile app
├── app.json               # Expo configuration
└── package.json
```

## 🔧 API Endpoints

The server exposes these endpoints:

- `GET /` - Web interface for browser access
- `GET /api/files` - JSON list of all files
- `GET /api/info` - Server information (name)
- `GET /download/:filename` - Download a specific file
- `UDP :3001` - Discovery service (responds to broadcast)

## 🌐 Network Requirements

- Both server and mobile app must be on the **same WiFi network**
- Server listens on port **3000** (HTTP) and **3001** (UDP discovery)
- Make sure your firewall allows these ports
- For iOS: Local network access permission required

## 🎨 Customization

### Server Name
Change the server name when starting the server, or modify the default in `server.js`:
```javascript
let SERVER_NAME = 'My Custom Server';
```

### Ports
Change the ports in `server.js`:
```javascript
const HTTP_PORT = 3000;
const DISCOVERY_PORT = 3001;
```

And update in `App.js`:
```javascript
const DISCOVERY_PORT = 3001;
```

### Styling
All styles are in the `App.js` file. Modify the `styles` object to customize colors, fonts, and layout.

## 🐛 Troubleshooting

### Server not discovered
- Ensure both devices are on the same WiFi network
- Check firewall settings on your Mac/PC
- Try manually entering IP address (future feature)
- Restart the server and app

### Files not showing
- Make sure files are in the `shared_files` folder
- Pull down to refresh the file list
- Check server terminal for errors

### Download failed
- Ensure stable network connection
- Check file permissions on server
- Verify app has storage permissions

### iOS Network Permission
If discovery doesn't work on iOS:
- Check Settings → Privacy → Local Network
- Enable access for Expo Go

## 📝 File Type Icons

The app automatically shows appropriate icons for:
- 📄 Documents (PDF, DOC, DOCX)
- 🖼️ Images (JPG, PNG, GIF)
- 🎥 Videos (MP4, MOV, AVI)
- 🎵 Audio (MP3, WAV, M4A)
- 📦 Archives (ZIP, RAR, 7Z)
- 📝 Text files (TXT, MD)
- 📎 Other files

## 🔐 Security Notes

⚠️ **This is designed for local network use only!**

- No authentication implemented
- Files are accessible to anyone on your network
- Do not expose the server to the internet
- Use only on trusted networks
- Do not share sensitive files

## 🚧 Future Enhancements

- [ ] Manual IP entry option
- [ ] File upload from mobile
- [ ] Delete files from mobile
- [ ] Search functionality
- [ ] File preview before download
- [ ] Authentication/password protection
- [ ] Multiple folder support
- [ ] File categories/filters
- [ ] Upload progress indicator
- [ ] Dark mode

## 📄 License

MIT License - feel free to use and modify as needed!

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 💬 Support

If you encounter any issues or have questions:
1. Check the Troubleshooting section
2. Review the logs in the server terminal
3. Open an issue on GitHub

## 🙏 Acknowledgments

- Built with Node.js and Express
- Mobile app powered by React Native & Expo
- Icons from Unicode emoji set

---

**Made with ❤️ for easy file sharing**

Star ⭐ this repo if you find it useful!