import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAppTheme } from '../theme';

export default function SettingsRow({ title, subtitle, onPress, value, onValueChange, last = false }) {
  const { colors } = useAppTheme();
  const content = (
    <>
      <View style={[styles.copy, !last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}
      </View>
      {onValueChange ? <Switch value={value} onValueChange={onValueChange} trackColor={{ true: colors.primary }} /> : <Text style={[styles.chevron, { color: colors.muted }]}>›</Text>}
    </>
  );

  if (onValueChange) return <View style={styles.row}>{content}</View>;
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.input }]}>{content}</Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, backgroundColor: 'transparent' },
  copy: { flex: 1, justifyContent: 'center', alignSelf: 'stretch', paddingVertical: 12 },
  title: { fontSize: 14, fontWeight: '600' },
  subtitle: { fontSize: 12, marginTop: 4 },
  chevron: { fontSize: 25, paddingLeft: 12 },
});
