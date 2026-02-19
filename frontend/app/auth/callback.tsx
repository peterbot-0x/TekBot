import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { useAuth } from '../../src/contexts/AuthContext';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { setUser } = useAuth();
  const hasProcessed = useRef(false);

  useEffect(() => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    if (hasProcessed.current) return;
    hasProcessed.current = true;

    const processAuth = async () => {
      try {
        const sessionId = params.session_id as string;
        if (!sessionId) {
          throw new Error('No session_id found');
        }

        const response = await axios.post(
          `${API_URL}/api/auth/google-session`,
          {},
          {
            headers: {
              'X-Session-ID': sessionId
            }
          }
        );

        await AsyncStorage.setItem('session_token', response.data.session_token);
        setUser(response.data.user);
        
        // Navigate to home
        router.replace('/(tabs)/home');
      } catch (error: any) {
        console.error('Auth callback error:', error);
        router.replace('/auth/login');
      }
    };

    processAuth();
  }, [params]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#10B981" />
      <Text style={styles.text}>Connexion en cours...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB'
  },
  text: {
    marginTop: 16,
    fontSize: 16,
    color: '#6B7280'
  }
});
