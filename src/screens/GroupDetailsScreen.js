import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import { addGroupMember, fetchGroup, removeGroupMember, renameGroup } from '../api/people';
import { authErrorMessage } from '../api/errorMessage';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

export default function GroupDetailsScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const { token, user, socket } = useAuth();
  const groupId = route.params?.groupId;
  const [group, setGroup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const isAdmin = group?.admins?.includes(user?.id);

  const load = useCallback(async () => {
    setLoading(true);
    try { setGroup(await fetchGroup(token, groupId)); setError(''); }
    catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, [token, groupId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    if (!socket) return undefined;
    const onUpdated = (updated) => { if (updated.id === groupId) setGroup(updated); };
    const onRemoved = (event) => { if (event.conversationId === groupId) navigation.goBack(); };
    socket.on('group:updated', onUpdated); socket.on('group:removed', onRemoved);
    return () => { socket.off('group:updated', onUpdated); socket.off('group:removed', onRemoved); };
  }, [socket, groupId, navigation]);

  const saveName = async () => {
    setWorking(true);
    try { setGroup(await renameGroup(token, groupId, newName)); setRenameOpen(false); }
    catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setWorking(false); }
  };

  const removeMember = (person) => Alert.alert('Remove member?', `Remove ${person.name} from this group?`, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => {
      setWorking(true);
      try { setGroup(await removeGroupMember(token, groupId, person.id)); }
      catch (requestError) { setError(authErrorMessage(requestError)); }
      finally { setWorking(false); }
    } },
  ]);

  if (loading) return <SafeAreaView style={[styles.safe, styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  if (!group) return <SafeAreaView style={[styles.safe, styles.center, { backgroundColor: colors.background }]}><Text style={{ color: colors.muted }}>{error || 'Group not found.'}</Text><Pressable onPress={load}><Text style={{ color: colors.primary, marginTop: 12 }}>Try again</Text></Pressable></SafeAreaView>;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.groupCard, { backgroundColor: colors.surface }]}><Avatar initials={group.title.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()} size={62} color={colors.primary} /><View style={styles.groupCopy}><Text style={[styles.title, { color: colors.text }]}>{group.title}</Text><Text style={[styles.subtitle, { color: colors.muted }]}>{group.participants.length} members · Created by {group.participants.find((person) => person.id === group.createdBy)?.name || 'a member'}</Text></View></View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {isAdmin ? <View style={styles.adminActions}>
          <Pressable onPress={() => { setNewName(group.title); setRenameOpen(true); }} style={[styles.action, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontWeight: '700' }}>Rename group</Text></Pressable>
          <Pressable onPress={() => navigation.navigate('CreateGroup', { conversationId: groupId })} style={[styles.action, { backgroundColor: colors.primary }]}><Text style={{ color: '#fff', fontWeight: '700' }}>Add members</Text></Pressable>
        </View> : null}
        <Text style={[styles.label, { color: colors.muted }]}>MEMBERS</Text>
        {group.participants.map((person) => {
          const admin = group.admins.includes(person.id);
          const initials = person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
          return <View key={person.id} style={[styles.member, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Avatar initials={initials} uri={person.avatarUrl} size={42} />
            <View style={styles.memberCopy}><Text style={[styles.memberName, { color: colors.text }]}>{person.name}{person.id === user?.id ? ' (you)' : ''}</Text><Text style={[styles.subtitle, { color: admin ? colors.primary : colors.muted }]}>{admin ? 'Admin' : person.email}</Text></View>
            {isAdmin && person.id !== group.createdBy ? <Pressable disabled={working} onPress={() => removeMember(person)}><Text style={styles.remove}>Remove</Text></Pressable> : null}
          </View>;
        })}
      </ScrollView>
      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <View style={styles.modalBackdrop}><View style={[styles.modal, { backgroundColor: colors.surface }]}><Text style={[styles.modalTitle, { color: colors.text }]}>Rename group</Text><TextInput value={newName} onChangeText={setNewName} maxLength={100} autoFocus style={[styles.input, { color: colors.text, backgroundColor: colors.input, borderColor: colors.border }]} /><View style={styles.modalActions}><Pressable onPress={() => setRenameOpen(false)}><Text style={{ color: colors.muted }}>Cancel</Text></Pressable><Pressable disabled={!newName.trim() || working} onPress={saveName}><Text style={{ color: colors.primary, fontWeight: '800' }}>{working ? 'Saving…' : 'Save'}</Text></Pressable></View></View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1 }, center: { alignItems: 'center', justifyContent: 'center' }, content: { padding: 20, paddingBottom: 28 }, groupCard: { minHeight: 96, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }, groupCopy: { flex: 1 }, title: { fontSize: 18, fontWeight: '800' }, subtitle: { fontSize: 11, marginTop: 4 }, adminActions: { flexDirection: 'row', gap: 9, marginTop: 17 }, action: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, label: { fontSize: 10, letterSpacing: 0.8, fontWeight: '800', marginTop: 25, marginBottom: 9 }, member: { minHeight: 62, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 11 }, memberCopy: { flex: 1 }, memberName: { fontSize: 13, fontWeight: '700' }, remove: { color: '#B42335', fontSize: 11, fontWeight: '700' }, error: { color: '#B42335', marginTop: 12 }, modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' }, modal: { padding: 20, borderRadius: 18 }, modalTitle: { fontWeight: '800', fontSize: 17, marginBottom: 14 }, input: { height: 45, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 22, marginTop: 18 },
});
