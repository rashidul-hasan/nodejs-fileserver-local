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
import { downloadAsync, documentDirectory, getInfoAsync } from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';

const DISCOVERY_PORT = 3001;
const DISCOVERY_TIMEOUT = 5000;
const STORAGE_KEY = '@recent_servers';
const DOWNLOAD_HISTORY_KEY = '@download_history';

export default function DownloadHistoryScreen() {
  const [downloadHistory, setDownloadHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDownloadHistory();
  }, []);

  const loadDownloadHistory = async () => {
    try {
      const history = await AsyncStorage.getItem(DOWNLOAD_HISTORY_KEY);
      setDownloadHistory(history ? JSON.parse(history) : []);
    } catch (error) {
      console.error('Failed to load download history:', error);
      Alert.alert('Error', 'Failed to load download history');
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    Alert.alert(
      'Clear History',
      'Are you sure you want to clear all download history?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.removeItem(DOWNLOAD_HISTORY_KEY);
              setDownloadHistory([]);
            } catch (error) {
              Alert.alert('Error', 'Failed to clear history');
            }
          },
        },
      ]
    );
  };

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

  const deleteDownload = (item) => {
    Alert.alert(
      'Delete Download',
      `Remove ${item.fileName} from history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const updatedHistory = downloadHistory.filter(
                historyItem => historyItem.id !== item.id
              );
              setDownloadHistory(updatedHistory);
              await AsyncStorage.setItem(
                DOWNLOAD_HISTORY_KEY,
                JSON.stringify(updatedHistory)
              );
            } catch (error) {
              Alert.alert('Error', 'Failed to delete download');
            }
          },
        },
      ]
    );
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderHistoryItem = ({ item }) => (
    <View style={styles.historyItem}>
      <View style={styles.historyItemContent}>
        <View style={styles.historyFileIcon}>
          <Text style={styles.historyFileIconText}>
            {getFileIcon(item.fileName)}
          </Text>
        </View>
        <View style={styles.historyFileInfo}>
          <Text style={styles.historyFileName} numberOfLines={1}>
            {item.fileName}
          </Text>
          <Text style={styles.historyFileMeta}>
            {formatSize(item.fileSize)} • {formatDate(item.downloadDate)}
          </Text>
          <Text style={styles.historyServerInfo}>
            From: {item.serverName} ({item.serverAddress})
          </Text>
        </View>
      </View>
      <View style={styles.historyActions}>
        <TouchableOpacity
          style={styles.historyOpenBtn}
          onPress={() => openFile(item.fileUri)}
        >
          <Text style={styles.historyOpenText}>Open</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.historyDeleteBtn}
          onPress={() => deleteDownload(item)}
        >
          <Text style={styles.historyDeleteText}>🗑️</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.historyContainer}>
      <StatusBar style="light" />
      
      <View style={styles.historyHeader}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.historyTitle}>Download History</Text>
        <TouchableOpacity 
          style={styles.clearHistoryBtn}
          onPress={clearHistory}
        >
          <Text style={styles.clearHistoryText}>Clear</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.historyLoading}>
          <ActivityIndicator size="large" color="#667eea" />
          <Text style={styles.historyLoadingText}>Loading history...</Text>
        </View>
      ) : downloadHistory.length === 0 ? (
        <View style={styles.historyEmpty}>
          <Text style={styles.historyEmptyIcon}>📋</Text>
          <Text style={styles.historyEmptyText}>No download history</Text>
          <Text style={styles.historyEmptySubtext}>
            Files you download will appear here
          </Text>
        </View>
      ) : (
        <FlatList
          data={downloadHistory}
          renderItem={renderHistoryItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.historyList}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={loadDownloadHistory}
            />
          }
        />
      )}
    </View>
  );
}

// Helper function for file icons (used in both components)
function getFileIcon(fileName) {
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