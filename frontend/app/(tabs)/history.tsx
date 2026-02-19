import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface IrrigationSession {
  session_id: string;
  device_id: string;
  status: string;
  start_time: string;
  end_time?: string;
  duration_minutes?: number;
}

interface Device {
  device_id: string;
  name: string;
}

export default function HistoryScreen() {
  const [history, setHistory] = useState<IrrigationSession[]>([]);
  const [devices, setDevices] = useState<{[key: string]: Device}>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      
      // Fetch devices first
      const devicesResponse = await axios.get(`${API_URL}/api/devices`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const devicesMap: {[key: string]: Device} = {};
      devicesResponse.data.forEach((device: Device) => {
        devicesMap[device.device_id] = device;
      });
      setDevices(devicesMap);

      // Fetch history for each device
      const allHistory: IrrigationSession[] = [];
      for (const device of devicesResponse.data) {
        try {
          const historyResponse = await axios.get(
            `${API_URL}/api/devices/${device.device_id}/irrigation-history`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          allHistory.push(...historyResponse.data);
        } catch (error) {
          // Skip if device has no history
        }
      }
      
      // Sort by start_time descending
      allHistory.sort((a, b) => 
        new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
      );
      setHistory(allHistory);
    } catch (error) {
      console.error('Error fetching history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />
      }
    >
      {history.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="time-outline" size={80} color="#D1D5DB" />
          <Text style={styles.emptyText}>Aucun historique</Text>
          <Text style={styles.emptySubtext}>
            Les sessions d'arrosage apparaîtront ici
          </Text>
        </View>
      ) : (
        history.map((session) => {
          const device = devices[session.device_id];
          return (
            <View key={session.session_id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.deviceInfo}>
                  <Ionicons name="water" size={20} color="#10B981" />
                  <Text style={styles.deviceName}>
                    {device?.name || 'Dispositif inconnu'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    session.status === 'active' ? styles.statusActive : styles.statusStopped
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      session.status === 'active' ? styles.statusTextActive : styles.statusTextStopped
                    ]}
                  >
                    {session.status === 'active' ? 'En cours' : 'Terminé'}
                  </Text>
                </View>
              </View>

              <View style={styles.cardContent}>
                <View style={styles.infoRow}>
                  <Ionicons name="play-circle-outline" size={16} color="#6B7280" />
                  <Text style={styles.infoLabel}>Début:</Text>
                  <Text style={styles.infoValue}>
                    {formatDate(session.start_time)} à {formatTime(session.start_time)}
                  </Text>
                </View>

                {session.end_time && (
                  <View style={styles.infoRow}>
                    <Ionicons name="stop-circle-outline" size={16} color="#6B7280" />
                    <Text style={styles.infoLabel}>Fin:</Text>
                    <Text style={styles.infoValue}>
                      {formatDate(session.end_time)} à {formatTime(session.end_time)}
                    </Text>
                  </View>
                )}

                {session.duration_minutes !== undefined && (
                  <View style={styles.infoRow}>
                    <Ionicons name="timer-outline" size={16} color="#6B7280" />
                    <Text style={styles.infoLabel}>Durée:</Text>
                    <Text style={styles.infoValue}>
                      {session.duration_minutes} minute{session.duration_minutes !== 1 ? 's' : ''}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB'
  },
  content: {
    padding: 16
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB'
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16
  },
  emptySubtext: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
    textAlign: 'center'
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  deviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  deviceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827'
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12
  },
  statusActive: {
    backgroundColor: '#DBEAFE'
  },
  statusStopped: {
    backgroundColor: '#D1FAE5'
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600'
  },
  statusTextActive: {
    color: '#1D4ED8'
  },
  statusTextStopped: {
    color: '#059669'
  },
  cardContent: {
    gap: 8
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  infoLabel: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500'
  },
  infoValue: {
    fontSize: 14,
    color: '#111827',
    flex: 1
  }
});
