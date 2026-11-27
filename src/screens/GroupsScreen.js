import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChatList from '../components/ChatList';
import ScreenHeader from '../components/ScreenHeader';
import { groups } from '../data/mockData';
import { useAppTheme } from '../theme';

export default function GroupsScreen({ navigation }) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.heading}>
        <ScreenHeader title="Groups" subtitle="Good things happen together" action={<Pressable onPress={() => Alert.alert('New group', 'Group creation will be added in a later milestone.')} style={[styles.add, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontSize: 24, lineHeight: 27 }}>＋</Text></Pressable>} />
        <View style={[styles.tip, { backgroundColor: colors.primarySoft }]}><Text style={styles.tipIcon}>✦</Text><Text style={[styles.tipText, { color: colors.text }]}>Stay close to your clubs, classes, and crew.</Text></View>
      </View>
      <ChatList data={groups} onChatPress={(group) => navigation.navigate('IndividualChat', { chatId: group.id, name: group.name })} contentContainerStyle={styles.list} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, heading: { paddingHorizontal: 20, paddingTop: 9 },
  add: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tip: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 13, gap: 9, marginBottom: 18 }, tipIcon: { color: '#2878E5', fontSize: 18 }, tipText: { fontSize: 12, fontWeight: '600' }, list: { paddingBottom: 18 },
});
