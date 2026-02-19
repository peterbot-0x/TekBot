import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert as RNAlert
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface NotificationSettings {
  push_enabled: boolean;
  email_enabled: boolean;
  alert_types: string[];
}

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings>({
    push_enabled: true,
    email_enabled: false,
    alert_types: ['all']
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const response = await axios.get(`${API_URL}/api/settings/notifications`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSettings(response.data);
    } catch (error) {
      console.error('Error fetching settings:', error);
    }
  };

  const updateSettings = async (newSettings: Partial<NotificationSettings>) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      const updatedSettings = { ...settings, ...newSettings };
      await axios.put(
        `${API_URL}/api/settings/notifications`,
        updatedSettings,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSettings(updatedSettings);
    } catch (error) {
      RNAlert.alert('Erreur', 'Échec de la mise à jour des paramètres');
    }
  };

  const handleLogout = () => {
    RNAlert.alert(
      'Déconnexion',
      'Voulez-vous vraiment vous déconnecter ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnexion',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/auth/login');
          }
        }
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Section */}
      <View style={styles.section}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            {user?.picture ? (
              <Ionicons name="person" size={40} color="#FFFFFF" />
            ) : (
              <Ionicons name="person" size={40} color="#FFFFFF" />
            )}
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.name}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
          </View>
        </View>
      </View>

      {/* Notifications Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        
        <View style={styles.settingCard}>
          <View style={styles.settingItem}>
            <View style={styles.settingInfo}>
              <Ionicons name="notifications" size={24} color="#10B981" />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Notifications push</Text>
                <Text style={styles.settingDescription}>
                  Recevoir des alertes en temps réel
                </Text>
              </View>
            </View>
            <Switch
              value={settings.push_enabled}
              onValueChange={(value) => updateSettings({ push_enabled: value })}
              trackColor={{ false: '#E5E7EB', true: '#86EFAC' }}
              thumbColor={settings.push_enabled ? '#10B981' : '#9CA3AF'}
            />
          </View>

          <View style={styles.separator} />

          <View style={styles.settingItem}>
            <View style={styles.settingInfo}>
              <Ionicons name="mail" size={24} color="#3B82F6" />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Notifications email</Text>
                <Text style={styles.settingDescription}>
                  Recevoir des résumés par email
                </Text>
              </View>
            </View>
            <Switch
              value={settings.email_enabled}
              onValueChange={(value) => updateSettings({ email_enabled: value })}
              trackColor={{ false: '#E5E7EB', true: '#93C5FD' }}
              thumbColor={settings.email_enabled ? '#3B82F6' : '#9CA3AF'}
            />
          </View>
        </View>
      </View>

      {/* WiFi & Device Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Dispositifs & Réseau</Text>
        
        <View style={styles.settingCard}>
          <TouchableOpacity style={styles.settingItem}>
            <View style={styles.settingInfo}>
              <Ionicons name="wifi" size={24} color="#8B5CF6" />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Configuration WiFi</Text>
                <Text style={styles.settingDescription}>
                  Gérer les réseaux WiFi des dispositifs
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* About Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>À propos</Text>
        
        <View style={styles.settingCard}>
          <TouchableOpacity style={styles.settingItem}>
            <View style={styles.settingInfo}>
              <Ionicons name="information-circle" size={24} color="#6B7280" />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Version de l'application</Text>
                <Text style={styles.settingDescription}>1.0.0</Text>
              </View>
            </View>
          </TouchableOpacity>

          <View style={styles.separator} />

          <TouchableOpacity style={styles.settingItem}>
            <View style={styles.settingInfo}>
              <Ionicons name="help-circle" size={24} color="#6B7280" />
              <View style={styles.settingText}>
                <Text style={styles.settingLabel}>Aide & Support</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Logout Button */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={24} color="#EF4444" />
        <Text style={styles.logoutText}>Déconnexion</Text>
      </TouchableOpacity>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Irrigation IoT © 2025</Text>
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
    padding: 16,
    paddingBottom: 32
  },
  section: {
    marginBottom: 24
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    marginBottom: 12,
    paddingHorizontal: 4
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16
  },
  profileInfo: {
    flex: 1
  },
  profileName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 4
  },
  profileEmail: {
    fontSize: 14,
    color: '#6B7280'
  },
  settingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  settingText: {
    marginLeft: 12,
    flex: 1
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#111827',
    marginBottom: 2
  },
  settingDescription: {
    fontSize: 13,
    color: '#6B7280'
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginLeft: 52
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    gap: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#EF4444'
  },
  footer: {
    alignItems: 'center',
    marginTop: 32,
    paddingVertical: 16
  },
  footerText: {
    fontSize: 12,
    color: '#9CA3AF'
  }
});
