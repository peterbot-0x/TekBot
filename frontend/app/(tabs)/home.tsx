import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Device {
  device_id: string;
  name: string;
  status: string;
  location?: string;
  last_seen?: string;
}

interface SensorReading {
  temperature: number;
  humidity: number;
  timestamp: string;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sensorsData, setSensorsData] = useState<{[key: string]: SensorReading}>({});

  useEffect(() => {
    fetchDevices();
  }, []);

  const fetchDevices = async () => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/api/devices`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDevices(response.data);
      
      // Fetch sensor data for each device
      for (const device of response.data) {
        fetchDeviceSensors(device.device_id);
      }
    } catch (error: any) {
      Alert.alert('Erreur', 'Impossible de charger les dispositifs');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchDeviceSensors = async (deviceId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(
        `${API_URL}/api/devices/${deviceId}/sensors/current`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data && response.data.temperature !== undefined) {
        setSensorsData(prev => ({ ...prev, [deviceId]: response.data }));
      }
    } catch (error) {
      // Silent fail for sensors
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchDevices();
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Bonjour,</Text>
          <Text style={styles.userName}>{user?.name || 'Utilisateur'}</Text>
        </View>
        <Ionicons name="water" size={40} color="#10B981" />
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Ionicons name="hardware-chip" size={24} color="#10B981" />
          <Text style={styles.statValue}>{devices.length}</Text>
          <Text style={styles.statLabel}>Dispositifs</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="checkmark-circle" size={24} color="#10B981" />
          <Text style={styles.statValue}>
            {devices.filter(d => d.status === 'online').length}
          </Text>
          <Text style={styles.statLabel}>En ligne</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="alert-circle" size={24} color="#EF4444" />
          <Text style={styles.statValue}>
            {devices.filter(d => d.status === 'offline').length}
          </Text>
          <Text style={styles.statLabel}>Hors ligne</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Mes Dispositifs</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/devices')}>
            <Text style={styles.seeAll}>Voir tout</Text>
          </TouchableOpacity>
        </View>

        {devices.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="hardware-chip-outline" size={64} color="#D1D5DB" />
            <Text style={styles.emptyText}>Aucun dispositif</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => router.push('/(tabs)/devices')}
            >
              <Text style={styles.addButtonText}>Ajouter un dispositif</Text>
            </TouchableOpacity>
          </View>
        ) : (
          devices.slice(0, 3).map(device => (
            <TouchableOpacity
              key={device.device_id}
              style={styles.deviceCard}
              onPress={() => router.push(`/device/${device.device_id}`)}
            >
              <View style={styles.deviceHeader}>
                <View style={styles.deviceInfo}>
                  <Text style={styles.deviceName}>{device.name}</Text>
                  {device.location && (
                    <Text style={styles.deviceLocation}>{device.location}</Text>
                  )}
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    device.status === 'online' ? styles.statusOnline : styles.statusOffline
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      device.status === 'online' ? styles.statusTextOnline : styles.statusTextOffline
                    ]}
                  >
                    {device.status === 'online' ? 'En ligne' : 'Hors ligne'}
                  </Text>
                </View>
              </View>

              {sensorsData[device.device_id] && (
                <View style={styles.sensorInfo}>
                  <View style={styles.sensorItem}>
                    <Ionicons name="thermometer" size={16} color="#F59E0B" />
                    <Text style={styles.sensorText}>
                      {sensorsData[device.device_id].temperature.toFixed(1)}°C
                    </Text>
                  </View>
                  <View style={styles.sensorItem}>
                    <Ionicons name="water" size={16} color="#3B82F6" />
                    <Text style={styles.sensorText}>
                      {sensorsData[device.device_id].humidity.toFixed(0)}%
                    </Text>
                  </View>
                </View>
              )}
            </TouchableOpacity>
          ))
        )}
      </View>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24
  },
  greeting: {
    fontSize: 16,
    color: '#6B7280'
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827'
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginHorizontal: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 8
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4
  },
  section: {
    marginBottom: 24
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827'
  },
  seeAll: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '600'
  },
  deviceCard: {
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
  deviceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12
  },
  deviceInfo: {
    flex: 1
  },
  deviceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4
  },
  deviceLocation: {
    fontSize: 14,
    color: '#6B7280'
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12
  },
  statusOnline: {
    backgroundColor: '#D1FAE5'
  },
  statusOffline: {
    backgroundColor: '#FEE2E2'
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600'
  },
  statusTextOnline: {
    color: '#059669'
  },
  statusTextOffline: {
    color: '#DC2626'
  },
  sensorInfo: {
    flexDirection: 'row',
    gap: 16
  },
  sensorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  sensorText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500'
  },
  emptyState: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center'
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 16,
    marginBottom: 24
  },
  addButton: {
    backgroundColor: '#10B981',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600'
  }
});
