import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SettingsRow from '../components/SettingsRow';
import { useAppTheme } from '../theme';

export default function SettingsScreen() {
  const { colors, isDark, setIsDark } = useAppTheme();
  const placeholder = (name) => Alert.alert(name, `${name} options will be available in a later milestone.`);
  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.intro, { color: colors.muted }]}>Make the app feel right for you.</Text>
        <Text style={[styles.label, { color: colors.muted }]}>APPEARANCE</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="Dark mode" subtitle={isDark ? 'On' : 'Off'} value={isDark} onValueChange={setIsDark} last />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>PREFERENCES</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="Notifications" subtitle="Messages and group activity" onPress={() => placeholder('Notifications')} />
          <SettingsRow title="Privacy" subtitle="Control who can reach you" onPress={() => placeholder('Privacy')} />
          <SettingsRow title="Help and support" onPress={() => placeholder('Help and support')} last />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>ABOUT</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="About ConnectX" subtitle="Version 1.0.0 · UI preview" onPress={() => placeholder('About ConnectX')} last />
        </View>
        <Text style={[styles.note, { color: colors.muted }]}>Settings are preview-only. Account and notification controls will be connected later.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28 },
  intro: { fontSize: 14, marginBottom: 25 }, label: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginBottom: 9, marginLeft: 3 },
  group: { borderRadius: 16, overflow: 'hidden', marginBottom: 22 },
  note: { fontSize: 11, textAlign: 'center', lineHeight: 17, marginHorizontal: 10 },
});
