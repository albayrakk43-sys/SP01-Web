import React, { useCallback, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import * as Notifications from 'expo-notifications';

// react-native-webview is native-only — import conditionally so web bundle doesn't crash
const WebView =
  Platform.OS !== 'web' ? require('react-native-webview').WebView : null;

const WHATSAPP_URL = 'https://web.whatsapp.com';

// Desktop Chrome UA so WhatsApp Web shows the full interface
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Configure how notifications are handled when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const NOTIFICATION_BRIDGE_JS = `
(function() {
  if (window.__waBridgeInstalled) return;
  window.__waBridgeInstalled = true;

  function BridgedNotification(title, options) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'WA_NOTIFICATION',
          title: String(title || ''),
          body: String((options && options.body) || ''),
          tag: String((options && options.tag) || ''),
        }));
      }
    } catch(e) {}
    this.close = function() {};
    this.addEventListener = function() {};
    this.removeEventListener = function() {};
    this.dispatchEvent = function() { return true; };
    this.onclick = null;
    this.onclose = null;
    this.onerror = null;
    this.onshow = null;
  }

  Object.defineProperties(BridgedNotification, {
    permission: { get: function() { return 'granted'; }, configurable: true },
    maxActions: { get: function() { return 2; }, configurable: true },
  });

  BridgedNotification.requestPermission = function(callback) {
    if (typeof callback === 'function') callback('granted');
    return Promise.resolve('granted');
  };

  window.Notification = BridgedNotification;
})();
true;
`;

function WebFallback() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.fallback,
        {
          paddingTop: Math.max(insets.top, 67),
          paddingBottom: Math.max(insets.bottom, 34),
        },
      ]}
    >
      <View style={styles.iconCircle}>
        <Text style={styles.iconText}>💬</Text>
      </View>
      <Text style={styles.fallbackTitle}>WhatsApp</Text>
      <Text style={styles.fallbackBody}>
        Scan the QR code with <Text style={styles.bold}>Expo Go</Text> on your
        Android phone to use WhatsApp Web as a native app.
      </Text>
    </View>
  );
}

function NativeScreen() {
  const webViewRef = useRef<InstanceType<typeof WebView>>(null);
  const canGoBackRef = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('whatsapp-messages', {
          name: 'WhatsApp Messages',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#25D366',
          sound: 'default',
          showBadge: true,
        });
      }
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        console.warn('[WhatsApp] Notification permission not granted');
      }
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const handler = () => {
        if (canGoBackRef.current && webViewRef.current) {
          webViewRef.current.goBack();
          return true;
        }
        return false;
      };
      BackHandler.addEventListener('hardwareBackPress', handler);
      return () => BackHandler.removeEventListener('hardwareBackPress', handler);
    }, []),
  );

  const onMessage = useCallback(async (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'WA_NOTIFICATION') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: data.title || 'WhatsApp',
            body: data.body || 'New message',
            sound: 'default',
            data: { tag: data.tag },
            ...(Platform.OS === 'android' ? { channelId: 'whatsapp-messages' } : {}),
          },
          trigger: null,
        });
      }
    } catch (_) {}
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar backgroundColor="#075E54" barStyle="light-content" />
      <WebView
        ref={webViewRef}
        source={{ uri: WHATSAPP_URL }}
        userAgent={DESKTOP_UA}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        startInLoadingState
        originWhitelist={['*']}
        mixedContentMode="always"
        injectedJavaScriptBeforeContentLoaded={NOTIFICATION_BRIDGE_JS}
        injectedJavaScript={NOTIFICATION_BRIDGE_JS}
        onMessage={onMessage}
        onNavigationStateChange={(state: { canGoBack: boolean }) => {
          canGoBackRef.current = state.canGoBack;
        }}
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#25D366" />
          </View>
        )}
      />
    </View>
  );
}

export default function WhatsAppScreen() {
  if (Platform.OS === 'web') return <WebFallback />;
  return <NativeScreen />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#075E54' },
  webview: { flex: 1 },
  loading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  fallback: {
    flex: 1,
    backgroundColor: '#075E54',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 16,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#128C7E',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  iconText: { fontSize: 44 },
  fallbackTitle: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: 'bold',
  },
  fallbackBody: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  bold: { fontWeight: '600', color: '#ffffff' },
});
