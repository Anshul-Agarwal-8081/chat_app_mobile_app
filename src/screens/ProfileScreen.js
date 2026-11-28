import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import ActionButton from '../components/ActionButton';
import ScreenHeader from '../components/ScreenHeader';
import SettingsRow from '../components/SettingsRow';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

export default function ProfileScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { user, logout } = useAuth();
  const displayName = user?.name || 'ConnectX User';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Profile" subtitle="Make ConnectX yours" />
        <View style={[styles.profileCard, { backgroundColor: colors.surface }]}>
          <Avatar initials={initials} color="#537FE8" size={72} online />
          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.email, { color: colors.muted }]}>{user?.email || ''}</Text>
            <Text style={[styles.bio, { color: colors.muted }]}>ConnectX member</Text>
          </View>
          <Pressable onPress={() => Alert.alert('Edit profile', 'Profile editing will be available in a later milestone.')}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Edit</Text></Pressable>
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>PREFERENCES</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="Settings" subtitle="Appearance, privacy, and more" onPress={() => navigation.navigate('Settings')} last />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>YOUR ACCOUNT</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="College community" subtitle="Campus members only" onPress={() => Alert.alert('College community', 'You are viewing a local UI preview.')} last />
        </View>
        <ActionButton label="Log out" variant="secondary" onPress={logout} />
        <Text style={[styles.version, { color: colors.muted }]}>ConnectX · Campus conversations made simple</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 28 },
  profileCard: { minHeight: 116, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 25 },
  profileInfo: { flex: 1 }, name: { fontSize: 15, fontWeight: '800' }, email: { fontSize: 11, marginTop: 4 }, bio: { fontSize: 11, marginTop: 7 },
  label: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginBottom: 9, marginLeft: 3 },
  group: { borderRadius: 16, overflow: 'hidden', marginBottom: 22 }, version: { textAlign: 'center', fontSize: 11, marginTop: 8 },
});
