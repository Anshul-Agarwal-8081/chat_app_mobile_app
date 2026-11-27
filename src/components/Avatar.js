import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme';

export default function Avatar({ initials, color, size = 52, online = false }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        <Text style={[styles.initials, { fontSize: size * 0.31 }]}>{initials}</Text>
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
