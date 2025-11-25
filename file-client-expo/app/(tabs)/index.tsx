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
import { downloadAsync, documentDirectory } from 'expo-file-system';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DISCOVERY_PORT = 3001;
const DISCOVERY_TIMEOUT = 5000;
const STORAGE_KEY = '@recent_servers';

export default function App() {
  const [servers, setServers] = useState([]);
  const [recentServers, setRecentServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);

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

  // Download file
  const downloadFile = async (fileName) => {
    try {
      const url = `http://${selectedServer.ip}:${selectedServer.port}/download/${encodeURIComponent(fileName)}`;
      const fileUri = documentDirectory + fileName;

      Alert.alert(
        'Download',
        `Download ${fileName}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Download',
            onPress: async () => {
              try {
                const result = await downloadAsync(url, fileUri);
                if (result) {
                  Alert.alert('Success', `Downloaded to ${result.uri}`);
                }
              } catch (err) {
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
    <TouchableOpacity style={styles.fileItem} onPress={() => downloadFile(item.name)}>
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
      <Text style={styles.downloadIcon}>⬇️</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {selectedServer ? selectedServer.name : 'File Client'}
        </Text>
        {selectedServer && (
          <TouchableOpacity
            style={styles.changeServerBtn}
            onPress={() => setShowServerModal(true)}
          >
            <Text style={styles.changeServerText}>Change Server</Text>
          </TouchableOpacity>
        )}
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
  serversListTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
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
});