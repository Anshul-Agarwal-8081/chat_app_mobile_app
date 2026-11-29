import { Image, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { useAppTheme } from '../theme';

export default function Avatar({ initials, color, uri, size = 52, online = false }) {
  const { colors } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [uri]);
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        {uri && !imageFailed ? <Image source={{ uri }} onError={() => setImageFailed(true)} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} /> : null}
        {!uri || imageFailed ? <Text style={[styles.initials, { fontSize: size * 0.31 }]}>{initials}</Text> : null}
      </View>
      {online ? <View style={[styles.online, { borderColor: colors.surface }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#FFFFFF', fontWeight: '700' },
  online: { position: 'absolute', right: 0, bottom: 1, width: 13, height: 13, borderWidth: 2, borderRadius: 7, backgroundColor: '#27C28A' },
});
