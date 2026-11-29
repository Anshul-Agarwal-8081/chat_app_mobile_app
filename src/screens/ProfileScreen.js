import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import ActionButton from '../components/ActionButton';
import ScreenHeader from '../components/ScreenHeader';
import SettingsRow from '../components/SettingsRow';
import { useAuth } from '../context/AuthContext';
import { updateProfile } from '../api/people';
import { useAppTheme } from '../theme';

export default function ProfileScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { token, user, logout, updateUser, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const displayName = user?.name || 'ConnectX User';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  useEffect(() => {
    let active = true;
    setLoading(true);
    refreshProfile().catch((error) => {
      if (active) Alert.alert('Profile unavailable', error.response?.data?.error || 'Could not load your profile.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    setUsername(user?.name || '');
    setBio(user?.bio || '');
    setAvatarUrl(user?.avatarUrl || '');
  }, [user]);

  const beginEdit = () => {
    setUsername(user?.name || ''); setBio(user?.bio || ''); setAvatarUrl(user?.avatarUrl || ''); setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateProfile(token, { username, bio, avatarUrl });
      await updateUser(updated);
      setEditing(false);
    } catch (error) {
      Alert.alert('Could not save profile', error.response?.data?.error || error.message || 'Please try again.');
    } finally { setSaving(false); }
  };

  const confirmLogout = () => Alert.alert('Log out?', 'You will need to sign in again to access your conversations.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: logout },
  ]);

  const field = (label, value, onChangeText, options = {}) => (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={options.placeholder || label} placeholderTextColor={colors.muted}
        style={[styles.field, { color: colors.text, backgroundColor: colors.input, borderColor: colors.border }, options.multiline && styles.multiline]}
        multiline={options.multiline} maxLength={options.maxLength} autoCapitalize={options.url ? 'none' : 'sentences'} keyboardType={options.url ? 'url' : 'default'} />
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Profile" subtitle="Make ConnectX yours" />
        <View style={[styles.profileCard, { backgroundColor: colors.surface }]}>
          <Avatar initials={initials} uri={user?.avatarUrl} color="#537FE8" size={72} />
          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.email, { color: colors.muted }]}>{user?.email || ''}</Text>
            <Text style={[styles.bio, { color: colors.muted }]}>{user?.bio || 'Add a short bio'}</Text>
          </View>
          {loading ? <ActivityIndicator color={colors.primary} /> : <Pressable onPress={beginEdit}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Edit</Text></Pressable>}
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>PREFERENCES</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="Settings" subtitle="Appearance, privacy, and more" onPress={() => navigation.navigate('Settings')} last />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>YOUR ACCOUNT</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="College community" subtitle="Campus members" onPress={() => Alert.alert('College community', 'Find and message ConnectX users from Contacts.')} last />
        </View>
        <ActionButton label="Log out" variant="secondary" onPress={confirmLogout} />
        <Text style={[styles.version, { color: colors.muted }]}>ConnectX · Campus conversations made simple</Text>
      </ScrollView>

      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modal, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Edit profile</Text>
            {field('Username', username, setUsername, { maxLength: 80 })}
            {field('Bio', bio, setBio, { multiline: true, maxLength: 280, placeholder: 'A little about you' })}
            {field('Profile picture URL', avatarUrl, setAvatarUrl, { url: true, placeholder: 'https://…' })}
            <Text style={[styles.hint, { color: colors.muted }]}>Use an image URL. Image uploads can be added with Cloudinary later.</Text>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditing(false)} style={[styles.action, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text></Pressable>
              <Pressable disabled={saving} onPress={save} style={[styles.action, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 28 },
  profileCard: { minHeight: 116, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 25 },
  profileInfo: { flex: 1 }, name: { fontSize: 15, fontWeight: '800' }, email: { fontSize: 11, marginTop: 4 }, bio: { fontSize: 11, marginTop: 7 },
  label: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginBottom: 9, marginLeft: 3 },
  group: { borderRadius: 16, overflow: 'hidden', marginBottom: 22 }, version: { textAlign: 'center', fontSize: 11, marginTop: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.38)' }, modal: { padding: 22, paddingBottom: 30, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  modalTitle: { fontSize: 20, fontWeight: '800', marginBottom: 16 }, fieldWrap: { marginBottom: 13 }, fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  field: { minHeight: 46, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, fontSize: 14 }, multiline: { minHeight: 78, paddingTop: 12, textAlignVertical: 'top' },
  hint: { fontSize: 11, marginTop: -2 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  action: { minWidth: 92, height: 42, borderWidth: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
