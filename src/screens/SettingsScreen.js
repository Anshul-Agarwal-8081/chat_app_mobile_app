import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SettingsRow from '../components/SettingsRow';
import { useAppTheme } from '../theme';
import { fetchConversations, fetchBlockedUsers, unblockUser } from '../api/people';
import { getMutedConversationIds, getNotificationsEnabled, setConversationMuted, setNotificationsEnabled } from '../api/preferences';
import { registerRemotePushNotifications, requestNotificationPermission, unregisterRemotePushNotifications } from '../api/notifications';
import { useAuth } from '../context/AuthContext';

export default function SettingsScreen() {
  const { colors, isDark, setIsDark } = useAppTheme();
  const { token, user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [mutedIds, setMutedIds] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([fetchConversations(token), fetchBlockedUsers(token), getMutedConversationIds(user?.id), getNotificationsEnabled(user?.id)]).then(([items, blocked, muted, notifications]) => {
      if (active) { setConversations(items); setBlockedUsers(blocked); setMutedIds(muted); setNotificationsEnabledState(notifications); setError(''); }
    }).catch(() => { if (active) setError('Some preferences could not be loaded. Pull down or return to retry.'); });
    return () => { active = false; };
  }, [token, user?.id]));

  const toggleMute = async (conversationId, muted) => {
    try { setMutedIds(await setConversationMuted(user?.id, conversationId, muted)); }
    catch { setError('Could not save this mute preference.'); }
  };

  const toggleNotifications = async (enabled) => {
    if (enabled) {
      try {
        if (!await requestNotificationPermission()) { Alert.alert('Notifications unavailable', 'Allow ConnectX notifications in system settings to turn message alerts on.'); return; }
      } catch { Alert.alert('Notifications unavailable', 'This device could not enable notifications.'); return; }
    }
    await setNotificationsEnabled(user?.id, enabled);
    setNotificationsEnabledState(enabled);
    try {
      if (enabled) await registerRemotePushNotifications(token, user?.id);
      else await unregisterRemotePushNotifications(token, user?.id);
    } catch {
      setError(enabled ? 'Local alerts are enabled, but remote push registration failed.' : 'Notifications are off locally, but the remote device token could not be removed.');
    }
  };

  const confirmUnblock = (person) => Alert.alert('Unblock user?', `Allow ${person.name} to start private chats again?`, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Unblock', onPress: async () => {
      try { await unblockUser(token, person.id); setBlockedUsers((current) => current.filter((item) => item.id !== person.id)); }
      catch { setError('Could not unblock this user.'); }
    } },
  ]);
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
          <SettingsRow title="Message notifications" subtitle={notificationsEnabled ? 'Allowed on this device' : 'Off'} value={notificationsEnabled} onValueChange={toggleNotifications} />
          <SettingsRow title="Blocked users" subtitle={`${blockedUsers.length} blocked`} onPress={() => Alert.alert('Blocked users', blockedUsers.length ? 'See the list below to unblock a person.' : 'You have not blocked anyone.')} />
          <SettingsRow title="Help and support" subtitle="ConnectX basics" onPress={() => Alert.alert('Help and support', 'Contact your course team for project support.')} last />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>MUTED CONVERSATIONS</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {conversations.length ? conversations.map((conversation, index) => {
            const peer = conversation.participants.find((item) => item.id !== user?.id);
            const title = conversation.type === 'group' ? conversation.title : peer?.name || 'Private chat';
            return <SettingsRow key={conversation.id} title={title} subtitle={conversation.type === 'group' ? 'Group chat' : 'Private conversation'} value={mutedIds.includes(conversation.id)} onValueChange={(muted) => toggleMute(conversation.id, muted)} last={index === conversations.length - 1} />;
          }) : <Text style={[styles.empty, { color: colors.muted }]}>Your conversations will appear here.</Text>}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {blockedUsers.length ? <><Text style={[styles.label, { color: colors.muted }]}>BLOCKED USERS</Text><View style={[styles.group, { backgroundColor: colors.surface }]}>{blockedUsers.map((person, index) => <SettingsRow key={person.id} title={person.name} subtitle={person.email} onPress={() => confirmUnblock(person)} last={index === blockedUsers.length - 1} />)}</View></> : null}
        <Text style={[styles.label, { color: colors.muted }]}>ABOUT</Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <SettingsRow title="About ConnectX" subtitle="Version 1.0.0" onPress={() => Alert.alert('About ConnectX', 'Campus conversations made simple.')} last />
        </View>
        <Text style={[styles.note, { color: colors.muted }]}>Mute preferences are stored on this device for your account.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28 },
  intro: { fontSize: 14, marginBottom: 25 }, label: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginBottom: 9, marginLeft: 3 },
  group: { borderRadius: 16, overflow: 'hidden', marginBottom: 22 },
  note: { fontSize: 11, textAlign: 'center', lineHeight: 17, marginHorizontal: 10 },
  empty: { padding: 16, fontSize: 12 }, error: { color: '#B42335', fontSize: 12, paddingBottom: 14 },
});
