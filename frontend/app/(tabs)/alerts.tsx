import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  Alert,
  RefreshControl
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Alert {
  alert_id: string;
  device_id: string;
  alert_type: string;
  condition: any;
  enabled: boolean;
  last_triggered?: string;
}

interface Device {
  device_id: string;
  name: string;
}

export default function AlertsScreen() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  
  // Form states
  const [selectedDevice, setSelectedDevice] = useState('');
  const [alertType, setAlertType] = useState('temperature');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      
      const [alertsResponse, devicesResponse] = await Promise.all([
        axios.get(`${API_URL}/api/alerts`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        axios.get(`${API_URL}/api/devices`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);
      
      setAlerts(alertsResponse.data);
      setDevices(devicesResponse.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleAddAlert = async () => {
    if (!selectedDevice) {
      Alert.alert('Erreur', 'Veuillez sélectionner un dispositif');
      return;
    }

    const condition: any = {};
    if (minValue) condition.min = parseFloat(minValue);
    if (maxValue) condition.max = parseFloat(maxValue);

    if (Object.keys(condition).length === 0) {
      Alert.alert('Erreur', 'Veuillez définir au moins une condition');
      return;
    }

    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.post(
        `${API_URL}/api/alerts`,
        {
          device_id: selectedDevice,
          alert_type: alertType,
          condition
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setModalVisible(false);
      setSelectedDevice('');
      setMinValue('');
      setMaxValue('');
      fetchData();
      Alert.alert('Succès', 'Alerte ajoutée');
    } catch (error: any) {
      Alert.alert('Erreur', error.response?.data?.detail || 'Échec de l\'ajout');
    }
  };

  const handleToggleAlert = async (alertId: string, enabled: boolean) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      await axios.put(
        `${API_URL}/api/alerts/${alertId}`,
        { enabled },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchData();
    } catch (error) {
      Alert.alert('Erreur', 'Échec de la mise à jour');
    }
  };

  const handleDeleteAlert = (alertId: string) => {
    Alert.alert(
      'Confirmer la suppression',
      'Voulez-vous vraiment supprimer cette alerte ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('session_token');
              await axios.delete(`${API_URL}/api/alerts/${alertId}`, {
                headers: { Authorization: `Bearer ${token}` }
              });
              fetchData();
              Alert.alert('Succès', 'Alerte supprimée');
            } catch (error) {
              Alert.alert('Erreur', 'Échec de la suppression');
            }
          }
        }
      ]
    );
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const getDeviceName = (deviceId: string) => {
    const device = devices.find(d => d.device_id === deviceId);
    return device?.name || 'Dispositif inconnu';
  };

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'temperature': return 'thermometer';
      case 'humidity': return 'water';
      case 'offline': return 'cloud-offline';
      default: return 'notifications';
    }
  };

  const getAlertTypeLabel = (type: string) => {
    switch (type) {
      case 'temperature': return 'Température';
      case 'humidity': return 'Humidité';
      case 'offline': return 'Hors ligne';
      case 'irrigation': return 'Arrosage';
      default: return type;
    }
  };

  const formatCondition = (condition: any, type: string) => {
    const unit = type === 'temperature' ? '°C' : '%';
    const parts = [];
    if (condition.min !== undefined) parts.push(`Min: ${condition.min}${unit}`);
    if (condition.max !== undefined) parts.push(`Max: ${condition.max}${unit}`);
    return parts.join(', ');
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />
        }
      >
        {alerts.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="notifications-outline" size={80} color="#D1D5DB" />
            <Text style={styles.emptyText}>Aucune alerte</Text>
            <Text style={styles.emptySubtext}>
              Configurez des alertes pour vos dispositifs
            </Text>
          </View>
        ) : (
          alerts.map(alert => (
            <View key={alert.alert_id} style={styles.alertCard}>
              <View style={styles.alertHeader}>
                <View style={styles.alertInfo}>
                  <View style={styles.alertIcon}>
                    <Ionicons name={getAlertIcon(alert.alert_type)} size={24} color="#F59E0B" />
                  </View>
                  <View style={styles.alertDetails}>
                    <Text style={styles.alertType}>{getAlertTypeLabel(alert.alert_type)}</Text>
                    <Text style={styles.deviceName}>{getDeviceName(alert.device_id)}</Text>
                    <Text style={styles.condition}>
                      {formatCondition(alert.condition, alert.alert_type)}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={alert.enabled}
                  onValueChange={(value) => handleToggleAlert(alert.alert_id, value)}
                  trackColor={{ false: '#E5E7EB', true: '#86EFAC' }}
                  thumbColor={alert.enabled ? '#10B981' : '#9CA3AF'}
                />
              </View>

              {alert.last_triggered && (
                <View style={styles.lastTriggered}>
                  <Ionicons name="time" size={14} color="#6B7280" />
                  <Text style={styles.lastTriggeredText}>
                    Dernière alerte: {new Date(alert.last_triggered).toLocaleString('fr-FR')}
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDeleteAlert(alert.alert_id)}
              >
                <Ionicons name="trash-outline" size={16} color="#EF4444" />
                <Text style={styles.deleteText}>Supprimer</Text>
              </TouchableOpacity>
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
              <Text style={styles.modalTitle}>Nouvelle Alerte</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#111827" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm}>
              <Text style={styles.label}>Dispositif *</Text>
              <View style={styles.pickerContainer}>
                {devices.map(device => (
                  <TouchableOpacity
                    key={device.device_id}
                    style={[
                      styles.pickerOption,
                      selectedDevice === device.device_id && styles.pickerOptionSelected
                    ]}
                    onPress={() => setSelectedDevice(device.device_id)}
                  >
                    <Text
                      style={[
                        styles.pickerOptionText,
                        selectedDevice === device.device_id && styles.pickerOptionTextSelected
                      ]}
                    >
                      {device.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Type d'alerte *</Text>
              <View style={styles.pickerContainer}>
                <TouchableOpacity
                  style={[
                    styles.pickerOption,
                    alertType === 'temperature' && styles.pickerOptionSelected
                  ]}
                  onPress={() => setAlertType('temperature')}
                >
                  <Ionicons name="thermometer" size={20} color={alertType === 'temperature' ? '#FFFFFF' : '#6B7280'} />
                  <Text
                    style={[
                      styles.pickerOptionText,
                      alertType === 'temperature' && styles.pickerOptionTextSelected
                    ]}
                  >
                    Température
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.pickerOption,
                    alertType === 'humidity' && styles.pickerOptionSelected
                  ]}
                  onPress={() => setAlertType('humidity')}
                >
                  <Ionicons name="water" size={20} color={alertType === 'humidity' ? '#FFFFFF' : '#6B7280'} />
                  <Text
                    style={[
                      styles.pickerOptionText,
                      alertType === 'humidity' && styles.pickerOptionTextSelected
                    ]}
                  >
                    Humidité
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Valeur minimale</Text>
              <TextInput
                style={styles.input}
                value={minValue}
                onChangeText={setMinValue}
                placeholder={alertType === 'temperature' ? 'Ex: 15' : 'Ex: 30'}
                keyboardType="numeric"
              />

              <Text style={styles.label}>Valeur maximale</Text>
              <TextInput
                style={styles.input}
                value={maxValue}
                onChangeText={setMaxValue}
                placeholder={alertType === 'temperature' ? 'Ex: 30' : 'Ex: 80'}
                keyboardType="numeric"
              />

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleAddAlert}
              >
                <Text style={styles.submitButtonText}>Créer l'alerte</Text>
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
    marginTop: 8,
    textAlign: 'center'
  },
  alertCard: {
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
  alertHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  alertInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  alertIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  alertDetails: {
    flex: 1
  },
  alertType: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2
  },
  deviceName: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 2
  },
  condition: {
    fontSize: 12,
    color: '#9CA3AF'
  },
  lastTriggered: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6'
  },
  lastTriggeredText: {
    fontSize: 12,
    color: '#6B7280'
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
  pickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 8
  },
  pickerOptionSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981'
  },
  pickerOptionText: {
    fontSize: 14,
    color: '#374151'
  },
  pickerOptionTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600'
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
