import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  RefreshControl
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Device {
  device_id: string;
  name: string;
  esp32_id: string;
  status: string;
  location?: string;
  wifi_ssid?: string;
  created_at: string;
}

export default function DevicesScreen() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [expandedDevice, setExpandedDevice] = useState<string | null>(null);
  
  // Form states
  const [name, setName] = useState('');
  const [esp32Id, setEsp32Id] = useState('');
  const [location, setLocation] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');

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
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de charger les dispositifs');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleAddDevice = async () => {
    if (!name || !esp32Id) {
      Alert.alert('Erreur', 'Veuillez remplir les champs obligatoires');
      return;
    }

    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.post(
        `${API_URL}/api/devices`,
        { name, esp32_id: esp32Id, location, wifi_ssid: wifiSsid },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setModalVisible(false);
      setName('');
      setEsp32Id('');
      setLocation('');
      setWifiSsid('');
      fetchDevices();
      Alert.alert('Succès', 'Dispositif ajouté avec succès');
    } catch (error: any) {
      Alert.alert('Erreur', error.response?.data?.detail || 'Échec de l\'ajout');
    }
  };

  const handleDeleteDevice = (deviceId: string, deviceName: string) => {
    Alert.alert(
      'Confirmer la suppression',
      `Voulez-vous vraiment supprimer "${deviceName}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('session_token');
              await axios.delete(`${API_URL}/api/devices/${deviceId}`, {
                headers: { Authorization: `Bearer ${token}` }
              });
              fetchDevices();
              Alert.alert('Succès', 'Dispositif supprimé');
            } catch (error) {
              Alert.alert('Erreur', 'Échec de la suppression');
            }
          }
        }
      ]
    );
  };

  const handleStartIrrigation = async (deviceId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.post(
        `${API_URL}/api/devices/${deviceId}/start-irrigation`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('Succès', 'Arrosage démarré');
      fetchDevices();
    } catch (error: any) {
      Alert.alert('Erreur', error.response?.data?.detail || 'Échec du démarrage');
    }
  };

  const handleStopIrrigation = async (deviceId: string) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.post(
        `${API_URL}/api/devices/${deviceId}/stop-irrigation`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('Succès', 'Arrosage arrêté');
      fetchDevices();
    } catch (error: any) {
      Alert.alert('Erreur', error.response?.data?.detail || 'Échec de l\'arrêt');
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchDevices();
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />
        }
      >
        {devices.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="hardware-chip-outline" size={80} color="#D1D5DB" />
            <Text style={styles.emptyText}>Aucun dispositif</Text>
            <Text style={styles.emptySubtext}>
              Ajoutez votre premier système d'arrosage
            </Text>
          </View>
        ) : (
          devices.map(device => (
            <View key={device.device_id} style={styles.deviceCard}>
              <TouchableOpacity
                style={styles.deviceHeader}
                onPress={() => setExpandedDevice(
                  expandedDevice === device.device_id ? null : device.device_id
                )}
              >
                <View style={styles.deviceMainInfo}>
                  <View style={styles.deviceIcon}>
                    <Ionicons name="hardware-chip" size={24} color="#10B981" />
                  </View>
                  <View style={styles.deviceDetails}>
                    <Text style={styles.deviceName}>{device.name}</Text>
                    {device.location && (
                      <Text style={styles.deviceLocation}>
                        <Ionicons name="location" size={12} color="#6B7280" /> {device.location}
                      </Text>
                    )}
                    <Text style={styles.deviceId}>ESP32: {device.esp32_id}</Text>
                  </View>
                </View>
                <View style={styles.deviceStatus}>
                  <View
                    style={[
                      styles.statusDot,
                      device.status === 'online' ? styles.statusOnline : styles.statusOffline
                    ]}
                  />
                  <Ionicons
                    name={expandedDevice === device.device_id ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#6B7280"
                  />
                </View>
              </TouchableOpacity>

              {expandedDevice === device.device_id && (
                <View style={styles.deviceActions}>
                  {device.wifi_ssid && (
                    <View style={styles.infoRow}>
                      <Ionicons name="wifi" size={16} color="#6B7280" />
                      <Text style={styles.infoText}>WiFi: {device.wifi_ssid}</Text>
                    </View>
                  )}

                  <View style={styles.actionButtons}>
                    <TouchableOpacity
                      style={[styles.actionButton, styles.startButton]}
                      onPress={() => handleStartIrrigation(device.device_id)}
                    >
                      <Ionicons name="play" size={20} color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Démarrer</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionButton, styles.stopButton]}
                      onPress={() => handleStopIrrigation(device.device_id)}
                    >
                      <Ionicons name="stop" size={20} color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Arrêter</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => handleDeleteDevice(device.device_id, device.name)}
                  >
                    <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    <Text style={styles.deleteText}>Supprimer</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setModalVisible(true)}
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nouveau Dispositif</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#111827" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.label}>Nom du dispositif *</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Ex: Jardin principal"
              />

              <Text style={styles.label}>ID ESP32 *</Text>
              <TextInput
                style={styles.input}
                value={esp32Id}
                onChangeText={setEsp32Id}
                placeholder="Ex: ESP32_001"
              />

              <Text style={styles.label}>Emplacement</Text>
              <TextInput
                style={styles.input}
                value={location}
                onChangeText={setLocation}
                placeholder="Ex: Jardin arrière"
              />

              <Text style={styles.label}>Réseau WiFi</Text>
              <TextInput
                style={styles.input}
                value={wifiSsid}
                onChangeText={setWifiSsid}
                placeholder="Ex: MonWiFi"
              />

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleAddDevice}
              >
                <Text style={styles.submitButtonText}>Ajouter le dispositif</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB'
  },
  content: {
    padding: 16,
    paddingBottom: 80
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
    marginTop: 8
  },
  deviceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  deviceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16
  },
  deviceMainInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  deviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  deviceDetails: {
    flex: 1
  },
  deviceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4
  },
  deviceLocation: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 2
  },
  deviceId: {
    fontSize: 11,
    color: '#9CA3AF'
  },
  deviceStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },
  statusOnline: {
    backgroundColor: '#10B981'
  },
  statusOffline: {
    backgroundColor: '#EF4444'
  },
  deviceActions: {
    padding: 16,
    paddingTop: 0,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6'
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12
  },
  infoText: {
    fontSize: 14,
    color: '#6B7280'
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8
  },
  startButton: {
    backgroundColor: '#10B981'
  },
  stopButton: {
    backgroundColor: '#EF4444'
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600'
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8
  },
  deleteText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600'
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end'
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB'
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827'
  },
  modalForm: {
    padding: 20
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16
  },
  submitButton: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600'
  }
});
