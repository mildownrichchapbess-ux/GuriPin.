import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { WebView } from 'react-native-webview';

const MOGADISHU_DISTRICTS = [
  { name: 'Wadajir (Medina)', lat: 2.0258, lng: 45.2932 },
  { name: 'Hodan', lat: 2.0445, lng: 45.3189 },
  { name: 'Howlwadag', lat: 2.0422, lng: 45.3348 },
  { name: 'Waberi', lat: 2.0279, lng: 45.3264 },
  { name: 'Hamari Jajab', lat: 2.0332, lng: 45.3442 },
  { name: 'Hamari Weyne', lat: 2.0365, lng: 45.3478 },
  { name: 'Shangani', lat: 2.0398, lng: 45.3515 },
  { name: 'Bondhere', lat: 2.0531, lng: 45.3492 },
  { name: 'Wardhigley', lat: 2.0525, lng: 45.3351 },
  { name: 'Yaqshid', lat: 2.0754, lng: 45.3412 },
  { name: 'Karan', lat: 2.0612, lng: 45.3589 },
  { name: 'Abdiaziz', lat: 2.0548, lng: 45.3672 },
  { name: 'Daynile', lat: 2.0789, lng: 45.2765 },
  { name: 'Dharkenley', lat: 2.0185, lng: 45.2684 },
  { name: 'Kaxda', lat: 2.0315, lng: 45.2356 },
  { name: 'Huriwa', lat: 2.0942, lng: 45.3387 },
  { name: 'Kahda / Heliwa North', lat: 2.1045, lng: 45.3124 },
  { name: 'Garasbaley', lat: 2.0490, lng: 45.2050 },
];

// Optional JSONBin configuration (replace with your bin ID and master key if desired)
const JSONBIN_BIN_ID = '';
const JSONBIN_API_KEY = '';

function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDuration(minutes) {
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export default function App() {
  const webViewRef = useRef(null);
  const [selectedDistrict, setSelectedDistrict] = useState(MOGADISHU_DISTRICTS[0].name);
  const [guriNum, setGuriNum] = useState('');
  const [userCoords, setUserCoords] = useState(null);
  const [pinCoords, setPinCoords] = useState({
    lat: MOGADISHU_DISTRICTS[0].lat,
    lng: MOGADISHU_DISTRICTS[0].lng,
    label: `${MOGADISHU_DISTRICTS[0].name} - Pin`,
  });
  const [loadingGps, setLoadingGps] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    handleGetLocation();
  }, []);

  const handleGetLocation = async () => {
    setLoadingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission',
          'Please allow location permission to show your current position and calculate distance.'
        );
        setLoadingGps(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      setUserCoords(coords);
      updateMapView(coords.lat, coords.lng, pinCoords.lat, pinCoords.lng, pinCoords.label);
    } catch (err) {
      Alert.alert('GPS Error', 'Unable to fetch current GPS location.');
    } finally {
      setLoadingGps(false);
    }
  };

  const updateMapView = (uLat, uLng, pLat, pLng, label) => {
    const payload = JSON.stringify({
      userLat: uLat,
      userLng: uLng,
      pinLat: pLat,
      pinLng: pLng,
      label: label || 'GuriPin Location',
    });
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`window.updateGuriPinMap(${payload}); true;`);
    }
  };

  const handleSearchPin = async () => {
    const cleanNum = guriNum.trim();
    const districtObj =
      MOGADISHU_DISTRICTS.find((d) => d.name === selectedDistrict) || MOGADISHU_DISTRICTS[0];

    if (!cleanNum) {
      setPinCoords({
        lat: districtObj.lat,
        lng: districtObj.lng,
        label: districtObj.name,
      });
      updateMapView(
        userCoords?.lat ?? null,
        userCoords?.lng ?? null,
        districtObj.lat,
        districtObj.lng,
        districtObj.name
      );
      return;
    }

    setSearching(true);
    try {
      let foundRecord = null;
      if (JSONBIN_BIN_ID && JSONBIN_API_KEY) {
        const res = await fetch(`https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}/latest`, {
          headers: { 'X-Master-Key': JSONBIN_API_KEY },
        });
        if (res.ok) {
          const data = await res.json();
          const records = Array.isArray(data?.record)
            ? data.record
            : Array.isArray(data?.record?.pins)
            ? data.record.pins
            : [];
          foundRecord = records.find(
            (item) =>
              String(item.guriNum || item.guri_num || '').toLowerCase() === cleanNum.toLowerCase() &&
              (!item.district ||
                String(item.district).toLowerCase() === districtObj.name.toLowerCase())
          );
        }
      }

      if (foundRecord && foundRecord.lat && foundRecord.lng) {
        const nextPin = {
          lat: Number(foundRecord.lat),
          lng: Number(foundRecord.lng),
          label: `${districtObj.name} • Guri #${cleanNum}`,
        };
        setPinCoords(nextPin);
        updateMapView(userCoords?.lat ?? null, userCoords?.lng ?? null, nextPin.lat, nextPin.lng, nextPin.label);
      } else {
        // Deterministic offset within district if not in JSONBin
        let hash = 0;
        const keyStr = `${districtObj.name}-${cleanNum}`;
        for (let i = 0; i < keyStr.length; i++) {
          hash = (hash * 31 + keyStr.charCodeAt(i)) % 10000;
        }
        const latOffset = ((hash % 100) - 50) * 0.00012;
        const lngOffset = ((Math.floor(hash / 100) % 100) - 50) * 0.00012;
        const nextPin = {
          lat: districtObj.lat + latOffset,
          lng: districtObj.lng + lngOffset,
          label: `${districtObj.name} • Guri #${cleanNum}`,
        };
        setPinCoords(nextPin);
        updateMapView(userCoords?.lat ?? null, userCoords?.lng ?? null, nextPin.lat, nextPin.lng, nextPin.label);
      }
    } catch (e) {
      Alert.alert('Search Error', 'Could not complete address lookup.');
    } finally {
      setSearching(false);
    }
  };

  const distanceKm =
    userCoords && pinCoords
      ? haversineDistanceKm(userCoords.lat, userCoords.lng, pinCoords.lat, pinCoords.lng)
      : null;

  const walkMinutes = distanceKm !== null ? (distanceKm / 5) * 60 : null;
  const driveMinutes = distanceKm !== null ? (distanceKm / 30) * 60 : null;

  const leafletHtml = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e8f5e9; }
    .pin-dot { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.35); }
    .red-pin { background: #dc2626; }
    .blue-pin { background: #2563eb; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true }).setView([${pinCoords.lat}, ${pinCoords.lng}], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    var pinMarker = L.circleMarker([${pinCoords.lat}, ${pinCoords.lng}], {
      radius: 9,
      fillColor: '#dc2626',
      color: '#ffffff',
      weight: 3,
      opacity: 1,
      fillOpacity: 0.95
    }).addTo(map).bindPopup(${JSON.stringify(pinCoords.label)});

    var userMarker = null;
    var routeLine = null;

    window.updateGuriPinMap = function(data) {
      if (data.pinLat && data.pinLng) {
        pinMarker.setLatLng([data.pinLat, data.pinLng]);
        if (data.label) {
          pinMarker.bindPopup(data.label);
        }
      }
      if (data.userLat && data.userLng) {
        if (!userMarker) {
          userMarker = L.circleMarker([data.userLat, data.userLng], {
            radius: 8,
            fillColor: '#2563eb',
            color: '#ffffff',
            weight: 3,
            opacity: 1,
            fillOpacity: 0.95
          }).addTo(map).bindPopup('My Location');
        } else {
          userMarker.setLatLng([data.userLat, data.userLng]);
        }
        var pts = [[data.userLat, data.userLng], [data.pinLat, data.pinLng]];
        if (!routeLine) {
          routeLine = L.polyline(pts, { color: '#15803d', weight: 4, dashArray: '6, 6' }).addTo(map);
        } else {
          routeLine.setLatLngs(pts);
        }
        var bounds = L.latLngBounds(pts);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      } else if (data.pinLat && data.pinLng) {
        map.setView([data.pinLat, data.pinLng], 15);
      }
    };
  </script>
</body>
</html>`;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" backgroundColor="#15803d" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>GuriPin</Text>
        <TouchableOpacity
          style={styles.gpsButton}
          onPress={handleGetLocation}
          disabled={loadingGps}
        >
          {loadingGps ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.gpsButtonText}>GPS</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.searchCard}>
        <Text style={styles.label}>Degmo (18 Mogadishu Districts)</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.districtScroll}
        >
          {MOGADISHU_DISTRICTS.map((d) => {
            const active = d.name === selectedDistrict;
            return (
              <TouchableOpacity
                key={d.name}
                style={[styles.districtChip, active && styles.districtChipActive]}
                onPress={() => setSelectedDistrict(d.name)}
              >
                <Text
                  style={[
                    styles.districtChipText,
                    active && styles.districtChipTextActive,
                  ]}
                >
                  {d.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.row}>
          <TextInput
            style={styles.input}
            placeholder="Guri-Num (e.g. 104)"
            placeholderTextColor="#6b7280"
            value={guriNum}
            onChangeText={setGuriNum}
            keyboardType="default"
          />
          <TouchableOpacity
            style={styles.searchButton}
            onPress={handleSearchPin}
            disabled={searching}
          >
            {searching ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.searchButtonText}>Raadi</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: leafletHtml }}
          style={styles.webview}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      </View>

      <View style={styles.infoBar}>
        <Text style={styles.infoPinTitle} numberOfLines={1}>
          {pinCoords.label}
        </Text>
        <Text style={styles.infoMetrics}>
          {distanceKm !== null
            ? `${distanceKm.toFixed(2)} km • Walk: ${formatDuration(walkMinutes)} • Drive: ${formatDuration(driveMinutes)}`
            : 'Enable GPS to view distance & travel time'}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    backgroundColor: '#15803d',
    paddingTop: Platform.OS === 'android' ? 38 : 48,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  gpsButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    minWidth: 56,
    alignItems: 'center',
  },
  gpsButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  searchCard: {
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803d',
    marginBottom: 6,
  },
  districtScroll: {
    maxHeight: 38,
    marginBottom: 10,
  },
  districtChip: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    justifyContent: 'center',
  },
  districtChipActive: {
    backgroundColor: '#15803d',
    borderColor: '#15803d',
  },
  districtChipText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '600',
  },
  districtChipTextActive: {
    color: '#ffffff',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#f9fafb',
  },
  searchButton: {
    backgroundColor: '#15803d',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  mapContainer: {
    flex: 1,
    backgroundColor: '#ecfdf5',
  },
  webview: {
    flex: 1,
  },
  infoBar: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  infoPinTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#dc2626',
    marginBottom: 2,
  },
  infoMetrics: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '500',
  },
});
