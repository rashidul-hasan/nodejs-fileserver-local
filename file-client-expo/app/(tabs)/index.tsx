import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  Modal,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
// import { downloadAsync, documentDirectory, getInfoAsync } from 'expo-file-system/legacy';
import * as FileSystem from 'expo-file-system';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

const DISCOVERY_PORT = 3001;
const DISCOVERY_TIMEOUT = 5000;
const STORAGE_KEY = '@recent_servers';
const DOWNLOAD_HISTORY_KEY = '@download_history';


// Main App Component
export default function FileClient() {
  const [servers, setServers] = useState([]);
  const [recentServers, setRecentServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [downloadingFiles, setDownloadingFiles] = useState({});

  // Load recent servers on mount
  useEffect(() => {
    loadRecentServers();
  }, []);

  // Load recent servers from storage
  const loadRecentServers = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        setRecentServers(JSON.parse(stored));
      }
    } catch (error) {
      console.error('Failed to load recent servers:', error);
    }
  };

  // Save recent servers to storage
  const saveRecentServers = async (serverList) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(serverList));
    } catch (error) {
      console.error('Failed to save recent servers:', error);
    }
  };

  // Add server to recent list
  const addToRecentServers = (server) => {
    const existing = recentServers.find(
      (s) => s.ip === server.ip && s.port === server.port
    );
    
    if (!existing) {
      const updated = [server, ...recentServers].slice(0, 5); // Keep last 5
      setRecentServers(updated);
      saveRecentServers(updated);
    }
  };

  // Remove server from recent list
  const removeFromRecentServers = (server) => {
    Alert.alert(
      'Remove Server',
      `Remove ${server.name} from recent servers?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const updated = recentServers.filter(
              (s) => !(s.ip === server.ip && s.port === server.port)
            );
            setRecentServers(updated);
            saveRecentServers(updated);
          },
        },
      ]
    );
  };

  // Discover servers on network
  const discoverServers = async () => {
    setDiscovering(true);
    setServers([]);

    try {
      const ip = await Network.getIpAddressAsync();
      const subnet = ip.substring(0, ip.lastIndexOf('.'));
      const foundServers = [];

      // Try common IP ranges (simplified for demo)
      const promises = [];
      for (let i = 1; i <= 254; i++) {
        const testIP = `${subnet}.${i}`;
        promises.push(
          fetch(`http://${testIP}:3000/api/info`, {
            method: 'GET',
            timeout: 1000,
          })
            .then((res) => res.json())
            .then((data) => {
              foundServers.push({
                name: data.name,
                ip: testIP,
                port: 3000,
              });
            })
            .catch(() => {}) // Ignore failures
        );
      }

      await Promise.allSettled(promises);
      setServers(foundServers);

      if (foundServers.length === 0) {
        Alert.alert('No Servers Found', 'Make sure your file server is running on the same network.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to discover servers: ' + error.message);
    } finally {
      setDiscovering(false);
    }
  };

  // Fetch files from selected server
  const fetchFiles = async (server) => {
    setLoading(true);
    try {
      const response = await fetch(`http://${server.ip}:${server.port}/api/files`);
      const data = await response.json();
      setFiles(data.files);
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch files: ' + error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Save download to history
  const saveDownloadToHistory = async (fileInfo) => {
    try {
      const existingHistory = await AsyncStorage.getItem(DOWNLOAD_HISTORY_KEY);
      const history = existingHistory ? JSON.parse(existingHistory) : [];
      
      const newEntry = {
        ...fileInfo,
        id: Date.now().toString(),
        downloadDate: new Date().toISOString(),
      };
      
      const updatedHistory = [newEntry, ...history].slice(0, 50); // Keep last 50 downloads
      await AsyncStorage.setItem(DOWNLOAD_HISTORY_KEY, JSON.stringify(updatedHistory));
    } catch (error) {
      console.error('Failed to save download history:', error);
    }
  };

  // Download file


const downloadFile = async (fileName) => {
  try {
    const url = `http://${selectedServer.ip}:${selectedServer.port}/download/${encodeURIComponent(fileName)}`;

    Alert.alert(
      'Download',
      `Download ${fileName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Download',
          onPress: async () => {
            try {
              // Set downloading state
              setDownloadingFiles(prev => ({
                ...prev,
                [fileName]: { progress: 0, status: 'downloading' }
              }));

              if (Platform.OS === 'android') {
                // Android: Use Storage Access Framework to save to Downloads
                const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
                
                if (!permissions.granted) {
                  Alert.alert('Permission Denied', 'Cannot save file without storage permission');
                  setDownloadingFiles(prev => ({
                    ...prev,
                    [fileName]: { progress: 0, status: 'error' }
                  }));
                  return;
                }

                // Download to cache first
                const tempUri = FileSystem.cacheDirectory + fileName;
                const downloadResult = await FileSystem.downloadAsync(url, tempUri);

                if (downloadResult.status === 200) {
                  // Create file in user-selected directory (typically Downloads)
                  const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(
                    permissions.directoryUri,
                    fileName,
                    'application/octet-stream' // Adjust mime type as needed
                  );

                  // Read the downloaded file and write to new location
                  const fileContent = await FileSystem.readAsStringAsync(tempUri, {
                    encoding: FileSystem.EncodingType.Base64,
                  });
                  
                  await FileSystem.StorageAccessFramework.writeAsStringAsync(
                    fileUri,
                    fileContent,
                    { encoding: FileSystem.EncodingType.Base64 }
                  );

                  // Clean up temp file
                  await FileSystem.deleteAsync(tempUri, { idempotent: true });

                  // Save to download history
                  const fileInfo = files.find(f => f.name === fileName);
                  if (fileInfo) {
                    await saveDownloadToHistory({
                      fileName,
                      fileSize: fileInfo.size,
                      fileUri,
                      serverName: selectedServer.name,
                      serverAddress: `${selectedServer.ip}:${selectedServer.port}`,
                    });
                  }

                  setDownloadingFiles(prev => ({
                    ...prev,
                    [fileName]: { progress: 100, status: 'completed', uri: fileUri }
                  }));

                  Alert.alert(
                    'Download Complete',
                    `${fileName} has been saved to Downloads.`,
                    [
                      { text: 'OK', style: 'default' },
                      {
                        text: 'View History',
                        onPress: () => router.push('history')
                      }
                    ]
                  );
                }
              } else {
                // iOS: Download to documentDirectory then offer to share/save
                const fileUri = FileSystem.documentDirectory + fileName;
                const downloadResult = await FileSystem.downloadAsync(url, fileUri);

                if (downloadResult.status === 200) {
                  // Save to download history
                  const fileInfo = files.find(f => f.name === fileName);
                  if (fileInfo) {
                    await saveDownloadToHistory({
                      fileName,
                      fileSize: fileInfo.size,
                      fileUri: downloadResult.uri,
                      serverName: selectedServer.name,
                      serverAddress: `${selectedServer.ip}:${selectedServer.port}`,
                    });
                  }

                  setDownloadingFiles(prev => ({
                    ...prev,
                    [fileName]: { progress: 100, status: 'completed', uri: downloadResult.uri }
                  }));

                  // iOS: Offer to save to Files app
                  const isAvailable = await Sharing.isAvailableAsync();
                  if (isAvailable) {
                    Alert.alert(
                      'Download Complete',
                      `${fileName} downloaded. Save to Files?`,
                      [
                        { text: 'Later', style: 'cancel' },
                        {
                          text: 'Save to Files',
                          onPress: async () => {
                            await Sharing.shareAsync(downloadResult.uri, {
                              UTI: 'public.item',
                              mimeType: 'application/octet-stream',
                            });
                          }
                        }
                      ]
                    );
                  }
                }
              }
            } catch (err) {
              setDownloadingFiles(prev => ({
                ...prev,
                [fileName]: { progress: 0, status: 'error' }
              }));
              Alert.alert('Error', 'Download failed: ' + err.message);
            }
          },
        },
      ]
    );
  } catch (error) {
    Alert.alert('Error', error.message);
  }
};

  // Open file
  const openFile = async (fileUri) => {
    try {
      const canOpen = await Linking.canOpenURL(fileUri);
      if (canOpen) {
        await Linking.openURL(fileUri);
      } else {
        Alert.alert('Error', 'Cannot open this file type');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to open file: ' + error.message);
    }
  };

  // Format file size
  const formatSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  // Format date
  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Get file icon
  const getFileIcon = (fileName) => {
    const ext = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
    const icons = {
      '.pdf': '📄',
      '.doc': '📄',
      '.docx': '📄',
      '.jpg': '🖼️',
      '.jpeg': '🖼️',
      '.png': '🖼️',
      '.gif': '🖼️',
      '.mp4': '🎥',
      '.mov': '🎥',
      '.avi': '🎥',
      '.mp3': '🎵',
      '.wav': '🎵',
      '.m4a': '🎵',
      '.zip': '📦',
      '.rar': '📦',
      '.7z': '📦',
      '.txt': '📝',
      '.md': '📝',
      '.apk': '🤖'
    };
    return icons[ext] || '📎';
  };

  // Select server
  const selectServer = (server) => {
    setSelectedServer(server);
    setShowServerModal(false);
    addToRecentServers(server);
    fetchFiles(server);
  };

  // Refresh files
  const onRefresh = () => {
    if (selectedServer) {
      setRefreshing(true);
      fetchFiles(selectedServer);
    }
  };

  // Render download progress
  const renderDownloadProgress = (fileName) => {
    const downloadInfo = downloadingFiles[fileName];
    if (!downloadInfo) return null;

    if (downloadInfo.status === 'downloading') {
      return (
        <View style={styles.downloadProgressContainer}>
          <ActivityIndicator size="small" color="#667eea" />
          <Text style={styles.downloadProgressText}>Downloading...</Text>
        </View>
      );
    } else if (downloadInfo.status === 'completed') {
      return (
        <View style={styles.downloadCompleteContainer}>
          <Text style={styles.downloadCompleteText}>✓ Downloaded</Text>
          <TouchableOpacity 
            style={styles.openFileBtn}
            onPress={() => openFile(downloadInfo.uri)}
          >
            <Text style={styles.openFileText}>Open</Text>
          </TouchableOpacity>
        </View>
      );
    } else if (downloadInfo.status === 'error') {
      return (
        <View style={styles.downloadErrorContainer}>
          <Text style={styles.downloadErrorText}>❌ Failed</Text>
        </View>
      );
    }

    return null;
  };

  // Render server item
  const renderServerItem = ({ item }) => (
    <TouchableOpacity style={styles.serverItem} onPress={() => selectServer(item)}>
      <View style={styles.serverIcon}>
        <Text style={styles.serverIconText}>🖥️</Text>
      </View>
      <View style={styles.serverInfo}>
        <Text style={styles.serverName}>{item.name}</Text>
        <Text style={styles.serverAddress}>
          {item.ip}:{item.port}
        </Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );

  // Render recent server item with delete option
  const renderRecentServerItem = ({ item }) => (
    <TouchableOpacity style={styles.serverItem} onPress={() => selectServer(item)}>
      <View style={styles.serverIcon}>
        <Text style={styles.serverIconText}>🖥️</Text>
      </View>
      <View style={styles.serverInfo}>
        <Text style={styles.serverName}>{item.name}</Text>
        <Text style={styles.serverAddress}>
          {item.ip}:{item.port}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.deleteBtn}
        onPress={() => removeFromRecentServers(item)}
      >
        <Text style={styles.deleteIcon}>🗑️</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  // Render file item
  const renderFileItem = ({ item }) => (
    <View style={styles.fileItem}>
      <TouchableOpacity 
        style={styles.fileContent}
        onPress={() => downloadFile(item.name)}
        disabled={downloadingFiles[item.name]?.status === 'downloading'}
      >
        <View style={styles.fileIcon}>
          <Text style={styles.fileIconText}>{getFileIcon(item.name)}</Text>
        </View>
        <View style={styles.fileInfo}>
          <Text style={styles.fileName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.fileMeta}>
            {formatSize(item.size)} • {formatDate(item.modified)}
          </Text>
        </View>
        {!downloadingFiles[item.name] && (
          <Text style={styles.downloadIcon}>⬇️</Text>
        )}
      </TouchableOpacity>
      
      {renderDownloadProgress(item.name)}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {selectedServer ? selectedServer.name : 'File Client'}
        </Text>
        <View style={styles.headerButtons}>
          {selectedServer && (
            <TouchableOpacity
              style={styles.historyBtn}
              onPress={() => router.push('history')}
            >
              <Text style={styles.historyBtnText}>📋</Text>
            </TouchableOpacity>
          )}
          {selectedServer && (
            <TouchableOpacity
              style={styles.changeServerBtn}
              onPress={() => setShowServerModal(true)}
            >
              <Text style={styles.changeServerText}>Change Server</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Main Content */}
      {!selectedServer ? (
        <View style={styles.welcomeContainer}>
          <Text style={styles.welcomeIcon}>📱</Text>
          <Text style={styles.welcomeTitle}>Welcome to File Client</Text>
          <Text style={styles.welcomeSubtitle}>
            Discover and connect to file servers on your network
          </Text>

          {recentServers.length > 0 && (
            <View style={styles.recentServersContainer}>
              <Text style={styles.sectionTitle}>Recent Servers</Text>
              <FlatList
                data={recentServers}
                renderItem={renderRecentServerItem}
                keyExtractor={(item, index) => `recent-${index}`}
                scrollEnabled={false}
              />
            </View>
          )}

          <TouchableOpacity
            style={styles.discoverBtn}
            onPress={discoverServers}
            disabled={discovering}
          >
            {discovering ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.discoverBtnText}>🔍 Discover Servers</Text>
            )}
          </TouchableOpacity>

          {servers.length > 0 && (
            <View style={styles.serversListContainer}>
              <Text style={styles.sectionTitle}>Available Servers</Text>
              <FlatList
                data={servers}
                renderItem={renderServerItem}
                keyExtractor={(item, index) => `discovered-${index}`}
                style={styles.serversList}
              />
            </View>
          )}
        </View>
      ) : (
        <View style={styles.filesContainer}>
          {loading && !refreshing ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#667eea" />
              <Text style={styles.loadingText}>Loading files...</Text>
            </View>
          ) : files.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>📭</Text>
              <Text style={styles.emptyText}>No files available</Text>
              <Text style={styles.emptySubtext}>Drop files in the server folder</Text>
            </View>
          ) : (
            <FlatList
              data={files}
              renderItem={renderFileItem}
              keyExtractor={(item, index) => index.toString()}
              contentContainerStyle={styles.filesList}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
            />
          )}
        </View>
      )}

      {/* Server Selection Modal */}
      <Modal
        visible={showServerModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowServerModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Server</Text>
            
            {recentServers.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Recent Servers</Text>
                <FlatList
                  data={recentServers}
                  renderItem={renderRecentServerItem}
                  keyExtractor={(item, index) => `modal-recent-${index}`}
                  scrollEnabled={false}
                  style={styles.modalRecentList}
                />
              </>
            )}

            <TouchableOpacity
              style={styles.discoverBtn}
              onPress={discoverServers}
              disabled={discovering}
            >
              {discovering ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.discoverBtnText}>🔍 Discover Servers</Text>
              )}
            </TouchableOpacity>
            {servers.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Available Servers</Text>
                <FlatList
                  data={servers}
                  renderItem={renderServerItem}
                  keyExtractor={(item, index) => `modal-discovered-${index}`}
                  style={styles.modalServersList}
                />
              </>
            )}
            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowServerModal(false)}
            >
              <Text style={styles.closeModalText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#667eea',
    paddingTop: Platform.OS === 'ios' ? 50 : 40,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginRight: 8,
  },
  historyBtnText: {
    color: '#fff',
    fontSize: 16,
  },
  changeServerBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  changeServerText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  welcomeContainer: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeIcon: {
    fontSize: 80,
    marginBottom: 20,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  recentServersContainer: {
    width: '100%',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  discoverBtn: {
    backgroundColor: '#667eea',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    minWidth: 200,
    alignItems: 'center',
  },
  discoverBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  serversListContainer: {
    marginTop: 24,
    width: '100%',
  },
  serversList: {
    maxHeight: 300,
  },
  serverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  serverIcon: {
    width: 48,
    height: 48,
    backgroundColor: '#667eea',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  serverIconText: {
    fontSize: 24,
  },
  serverInfo: {
    flex: 1,
  },
  serverName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  serverAddress: {
    fontSize: 13,
    color: '#999',
  },
  chevron: {
    fontSize: 24,
    color: '#ccc',
  },
  deleteBtn: {
    padding: 8,
  },
  deleteIcon: {
    fontSize: 20,
  },
  filesContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#999',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#bbb',
  },
  filesList: {
    padding: 16,
  },
  fileItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },
  fileContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  fileIcon: {
    width: 48,
    height: 48,
    backgroundColor: '#667eea',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  fileIconText: {
    fontSize: 24,
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  fileMeta: {
    fontSize: 13,
    color: '#999',
  },
  downloadIcon: {
    fontSize: 24,
    marginLeft: 12,
  },
  downloadProgressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
  },
  downloadProgressText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666',
  },
  downloadCompleteContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#d4edda',
    borderTopWidth: 1,
    borderTopColor: '#c3e6cb',
  },
  downloadCompleteText: {
    fontSize: 14,
    color: '#155724',
    fontWeight: '600',
  },
  openFileBtn: {
    backgroundColor: '#28a745',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  openFileText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  downloadErrorContainer: {
    padding: 12,
    backgroundColor: '#f8d7da',
    borderTopWidth: 1,
    borderTopColor: '#f5c6cb',
  },
  downloadErrorText: {
    fontSize: 14,
    color: '#721c24',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  modalServersList: {
    marginTop: 16,
    marginBottom: 16,
  },
  modalRecentList: {
    marginBottom: 16,
  },
  closeModalBtn: {
    backgroundColor: '#f0f0f0',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeModalText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  // History Screen Styles
  historyContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  historyHeader: {
    backgroundColor: '#667eea',
    paddingTop: Platform.OS === 'ios' ? 50 : 40,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  historyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
  },
  clearHistoryBtn: {
    padding: 8,
  },
  clearHistoryText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  historyLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyLoadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  historyEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  historyEmptyIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.5,
  },
  historyEmptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#999',
    marginBottom: 8,
  },
  historyEmptySubtext: {
    fontSize: 14,
    color: '#bbb',
    textAlign: 'center',
  },
  historyList: {
    padding: 16,
  },
  historyItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  historyItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyFileIcon: {
    width: 48,
    height: 48,
    backgroundColor: '#667eea',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  historyFileIconText: {
    fontSize: 20,
  },
  historyFileInfo: {
    flex: 1,
  },
  historyFileName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  historyFileMeta: {
    fontSize: 13,
    color: '#666',
    marginBottom: 2,
  },
  historyServerInfo: {
    fontSize: 12,
    color: '#999',
  },
  historyActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  historyOpenBtn: {
    backgroundColor: '#667eea',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 8,
  },
  historyOpenText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  historyDeleteBtn: {
    padding: 8,
  },
  historyDeleteText: {
    fontSize: 16,
  },
});