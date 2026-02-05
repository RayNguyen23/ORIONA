import React from 'react';
import { View, StyleSheet, TouchableOpacity, ActivityIndicator, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { Maximize2 } from 'lucide-react-native';

interface AssetViewerWebViewProps {
  viewerUrl: string;
  style?: object;
  showFullscreenButton?: boolean;
}

export default function AssetViewerWebView({
  viewerUrl,
  style,
  showFullscreenButton = true,
}: AssetViewerWebViewProps) {
  const handleOpenFullscreen = () => {
    WebBrowser.openBrowserAsync(viewerUrl, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
    });
  };

  if (!viewerUrl) {
    return (
      <View style={[styles.container, style]}>
        <Text style={styles.placeholder}>No 3D model</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <WebView
        source={{ uri: viewerUrl }}
        style={styles.webview}
        scrollEnabled={false}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#6366f1" />
            <Text style={styles.loadingText}>Loading 3D...</Text>
          </View>
        )}
      />
      {showFullscreenButton && (
        <TouchableOpacity
          style={styles.fullscreenButton}
          onPress={handleOpenFullscreen}
          activeOpacity={0.8}
        >
          <Maximize2 size={20} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0d0d',
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: '#0d0d0d',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0d0d0d',
  },
  loadingText: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
  },
  placeholder: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
  },
  fullscreenButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
